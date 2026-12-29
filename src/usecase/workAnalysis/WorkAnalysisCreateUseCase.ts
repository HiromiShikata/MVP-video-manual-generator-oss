import type { Recording } from "../../domain/recording/Recording";
import { toJstCalendarDate } from "../../domain/shared/toJstCalendarDate";
import {
	createWorkSharingRequest,
	type WorkSharingRequest,
} from "../../domain/sharing/WorkSharingRequest";
import type { Work } from "../../domain/work/Work";
import {
	createWorkOccurrence,
	type WorkOccurrence,
} from "../../domain/work/WorkOccurrence";
import { canRunWorkAnalysis } from "../../domain/workAnalysis/canRunWorkAnalysis";
import {
	computeWorkUserStatistics,
	type WorkUserStatistics,
	type WorkUserStatisticsResult,
	type WorkUserStatisticsSource,
} from "../../domain/workAnalysis/computeWorkUserStatistics";
import { findPreviousDayRecorderUserIds } from "../../domain/workAnalysis/findPreviousDayRecorderUserIds";
import { planDailyWorkSharingRequests } from "../../domain/workAnalysis/planDailyWorkSharingRequests";
import type { WorkAnalysis } from "../../domain/workAnalysis/WorkAnalysis";
import type {
	ExtractedWork,
	ExtractionRecording,
	RecordingAnalysisFailure,
	RecordingAnalysisFailureRepository,
	RecordingAudioSource,
	RecordingFrameSource,
	RecordingScreenReader,
	RecordingSegmentTranscriber,
	WorkAnalysisRepository,
	WorkExtractor,
} from "./workAnalysisPorts";

export interface WorkAnalysisCreateDependencies {
	recordingAudioSource: RecordingAudioSource;
	recordingSegmentTranscriber: RecordingSegmentTranscriber;
	recordingFrameSource: RecordingFrameSource;
	recordingScreenReader: RecordingScreenReader;
	workExtractor: WorkExtractor;
	workAnalysisRepository: WorkAnalysisRepository;
	recordingAnalysisFailureRepository: RecordingAnalysisFailureRepository;
}

export interface WorkAnalysisCreateInput {
	tenantId: string;
	workAnalysisId: string;
	analyzedAt: string;
	previousDayJstCalendarDate: string;
	recordings: Recording[];
}

export type WorkAnalysisCreateResult =
	| {
			status: "created";
			workAnalysis: WorkAnalysis;
			sharingRequestCount: number;
	  }
	| {
			status: "skipped";
			reason: "notEnoughRecordingDays";
			recordingDayCount: number;
	  }
	| {
			status: "error";
			reason:
				| "invalidRecordingTime"
				| "noAnalyzedDay"
				| "noRecordedWorkingTime"
				| "invalidOccurrenceRange";
	  };

const secondsBetween = (startedAt: string, stoppedAt: string): number =>
	(Date.parse(stoppedAt) - Date.parse(startedAt)) / 1000;

const errorMessage = (error: unknown): string =>
	error instanceof Error ? error.message : String(error);

export const WorkAnalysisCreateUseCase =
	(dependencies: WorkAnalysisCreateDependencies) =>
	async (input: WorkAnalysisCreateInput): Promise<WorkAnalysisCreateResult> => {
		const savedRecordings: Array<
			Recording & { stoppedAt: string; jstCalendarDate: string }
		> = [];
		for (const recording of input.recordings) {
			const stoppedAt = recording.stoppedAt;
			if (recording.recordingStatus !== "saved" || stoppedAt === null) continue;

			const startedDate = toJstCalendarDate(recording.startedAt);
			const stoppedDate = toJstCalendarDate(stoppedAt);
			if (startedDate.status === "error" || stoppedDate.status === "error")
				return { status: "error", reason: "invalidRecordingTime" };
			if (secondsBetween(recording.startedAt, stoppedAt) <= 0) continue;

			savedRecordings.push({
				...recording,
				stoppedAt,
				jstCalendarDate: startedDate.jstCalendarDate,
			});
		}

		const savedRecordingDays = savedRecordings.map(
			(recording) => recording.jstCalendarDate,
		);
		if (!canRunWorkAnalysis(savedRecordingDays)) {
			return {
				status: "skipped",
				reason: "notEnoughRecordingDays",
				recordingDayCount: new Set(savedRecordingDays).size,
			};
		}

		const extractionRecordings: ExtractionRecording[] = [];
		const extractedSavedRecordings: typeof savedRecordings = [];
		const recordingFailures: unknown[] = [];
		const failureSaveFailures: unknown[] = [];
		const failedRecordingIds = new Set<string>();
		for (const recording of savedRecordings) {
			try {
				const transcriptParts: string[] = [];
				const segments =
					await dependencies.recordingAudioSource.readRecordingSegments(
						recording.recordingId,
					);
				for (const segment of segments)
					transcriptParts.push(
						await dependencies.recordingSegmentTranscriber.transcribeRecordingSegment(
							segment,
						),
					);
				const frames =
					await dependencies.recordingFrameSource.readRecordingFrames(
						recording.recordingId,
					);
				const screenReadings =
					frames.length === 0
						? []
						: await dependencies.recordingScreenReader.readRecordingScreens(
								frames,
							);
				extractionRecordings.push({
					recordingId: recording.recordingId,
					durationSeconds: secondsBetween(
						recording.startedAt,
						recording.stoppedAt,
					),
					transcriptText: transcriptParts.join("\n"),
					screenReadings,
				});
				extractedSavedRecordings.push(recording);
			} catch (error) {
				failedRecordingIds.add(String(recording.recordingId));
				recordingFailures.push(error);
				const failure: RecordingAnalysisFailure = {
					tenantId: input.tenantId,
					workAnalysisId: input.workAnalysisId,
					recordingId: recording.recordingId,
					reason: errorMessage(error),
				};
				console.error("recording analysis failed", failure);
				try {
					await dependencies.recordingAnalysisFailureRepository.saveRecordingAnalysisFailure(
						failure,
					);
				} catch (saveError) {
					console.error("recording analysis failure not saved", saveError);
					failureSaveFailures.push(saveError);
				}
			}
		}
		if (recordingFailures.length > 0 && extractionRecordings.length === 0)
			throw new AggregateError(
				[...recordingFailures, ...failureSaveFailures],
				"no recording could be analysed",
			);

		const stopWithError = (
			reason: Extract<WorkAnalysisCreateResult, { status: "error" }>["reason"],
		): WorkAnalysisCreateResult => {
			if (recordingFailures.length === 0 && failureSaveFailures.length === 0)
				return { status: "error", reason };
			throw new AggregateError(
				[
					...recordingFailures,
					...failureSaveFailures,
					new Error(`work analysis stopped with ${reason}`),
				],
				"recording analysis failed",
			);
		};

		const extractedRecordingDays = extractedSavedRecordings.map(
			(recording) => recording.jstCalendarDate,
		);
		const analyzedRecordingDayCount = new Set(extractedRecordingDays).size;

		const extractedWorks: ExtractedWork[] =
			await dependencies.workExtractor.extractWorks({
				recordings: extractionRecordings,
			});

		const recorderUserIdByRecordingId = new Map<string, string>(
			extractedSavedRecordings.map((recording) => [
				recording.recordingId,
				recording.recorderUserId,
			]),
		);
		const recordingDurationByRecordingId = new Map<string, number>(
			extractedSavedRecordings.map((recording) => [
				recording.recordingId,
				secondsBetween(recording.startedAt, recording.stoppedAt),
			]),
		);
		const works: Work[] = [];
		const occurrences: WorkOccurrence[] = [];
		const statisticsSources: WorkUserStatisticsSource[] = [];
		const invalidOccurrences: unknown[] = [];
		let hasOccurrenceBeyondRecordingDuration = false;
		extractedWorks.forEach((extractedWork, index) => {
			const workId = `${input.workAnalysisId}:work:${index + 1}`;
			const workOccurrences: WorkOccurrence[] = [];
			for (const extracted of extractedWork.occurrences) {
				if (failedRecordingIds.has(extracted.recordingId)) continue;
				const workerUserId = recorderUserIdByRecordingId.get(
					extracted.recordingId,
				);
				if (workerUserId === undefined) {
					invalidOccurrences.push(extracted);
					continue;
				}
				const recordingDuration = recordingDurationByRecordingId.get(
					extracted.recordingId,
				);
				if (
					recordingDuration !== undefined &&
					extracted.endOffsetSeconds > recordingDuration
				) {
					hasOccurrenceBeyondRecordingDuration = true;
				}
				const created = createWorkOccurrence({
					workId,
					recordingId: extracted.recordingId,
					workerUserId,
					startOffsetSeconds: extracted.startOffsetSeconds,
					endOffsetSeconds: extracted.endOffsetSeconds,
				});
				if (created.status === "error") {
					invalidOccurrences.push(extracted);
					continue;
				}
				workOccurrences.push(created.occurrence);
			}
			statisticsSources.push({
				workId,
				workName: extractedWork.workName,
				occurrences: workOccurrences,
			});
			occurrences.push(...workOccurrences);
		});
		if (invalidOccurrences.length > 0)
			return stopWithError("invalidOccurrenceRange");

		const workingSecondsByWorker = new Map<string, number>();
		for (const recording of extractedSavedRecordings) {
			const seconds = secondsBetween(recording.startedAt, recording.stoppedAt);
			workingSecondsByWorker.set(
				recording.recorderUserId,
				(workingSecondsByWorker.get(recording.recorderUserId) ?? 0) + seconds,
			);
		}

		const statisticsResult: WorkUserStatisticsResult =
			computeWorkUserStatistics({
				analyzedRecordingDayCount,
				workingSecondsByWorker: [...workingSecondsByWorker].map(
					([workerUserId, workingSeconds]) => ({
						workerUserId,
						workingSeconds,
					}),
				),
				works: statisticsSources,
			});
		if (statisticsResult.status === "error")
			return stopWithError(statisticsResult.reason);
		const statistics: WorkUserStatistics[] = statisticsResult.statistics;

		for (const source of statisticsSources) {
			works.push({
				workId: source.workId,
				workAnalysisId: input.workAnalysisId,
				workName: source.workName,
				dailyOccurrenceCount:
					source.occurrences.length / analyzedRecordingDayCount,
				dailyTimeSpentSeconds:
					source.occurrences.reduce(
						(total, occurrence) =>
							total +
							occurrence.endOffsetSeconds -
							occurrence.startOffsetSeconds,
						0,
					) / analyzedRecordingDayCount,
			});
		}

		const previousDayRecorders = findPreviousDayRecorderUserIds({
			recordings: extractedSavedRecordings,
			targetJstCalendarDate: input.previousDayJstCalendarDate,
		});
		if (previousDayRecorders.status === "error")
			return stopWithError("invalidRecordingTime");
		const recorderUserIds =
			previousDayRecorders.status === "found"
				? previousDayRecorders.recorderUserIds
				: [];

		const sharingRequests: WorkSharingRequest[] = [];
		const requestFailures: unknown[] = [];
		for (const requestInput of planDailyWorkSharingRequests({
			recorderUserIds,
			statistics,
			deliveredAt: input.analyzedAt,
		})) {
			const created = createWorkSharingRequest(requestInput);
			if (created.status === "error") {
				requestFailures.push(created.reason);
				continue;
			}
			const { request } = created;
			sharingRequests.push({
				workSharingRequestId: request.workSharingRequestId,
				recipientUserId: request.recipientUserId,
				workId: request.workId,
				deliveredAt: request.deliveredAt,
				estimatedRequiredMinutes: request.estimatedRequiredMinutes,
				requestStatus: request.requestStatus,
			});
		}
		if (requestFailures.length > 0)
			throw new AggregateError(
				[...requestFailures, ...recordingFailures, ...failureSaveFailures],
				"sharing request creation failed",
			);
		if (hasOccurrenceBeyondRecordingDuration)
			return stopWithError("invalidOccurrenceRange");

		const workAnalysis: WorkAnalysis = {
			workAnalysisId: input.workAnalysisId,
			tenantId: input.tenantId,
			analyzedAt: input.analyzedAt,
			analyzedRecordingDayCount,
		};
		await dependencies.workAnalysisRepository.saveWorkAnalysisSnapshot({
			workAnalysis,
			works,
			occurrences,
			workUserStatistics: statistics,
			sharingRequests,
		});
		if (recordingFailures.length > 0 || failureSaveFailures.length > 0)
			throw new AggregateError(
				[...recordingFailures, ...failureSaveFailures],
				"recording analysis failed",
			);
		return {
			status: "created",
			workAnalysis,
			sharingRequestCount: sharingRequests.length,
		};
	};
