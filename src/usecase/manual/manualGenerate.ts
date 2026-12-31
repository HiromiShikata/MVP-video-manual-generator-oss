import {
	createManualDocument,
	type ManualDocumentErrorReason,
} from "../../domain/manual/createManualDocument";
import type { Manual } from "../../domain/manual/Manual";
import {
	appendManualVersion,
	type ManualVersion,
} from "../../domain/manual/ManualVersion";
import type { ManualId, RecordingId, UserId } from "../../domain/shared/ids";
import type { RecordingFrame } from "../workAnalysis/workAnalysisPorts";
import type {
	ConsumeDailyOperation,
	ManualClock,
	ManualDocumentStore,
	ManualIdGenerator,
	ManualRecordingFrameSource,
	ManualRecordingSegmentSource,
	ManualRepository,
	ManualSource,
	ManualSourceReader,
	ManualStepDraft,
	ManualStepWriter,
	RecordingAudioSource,
	RecordingSegmentTranscriber,
} from "./manualPorts";
import {
	type ManualFrame,
	maxManualStepFrames,
	selectManualStepFrames,
} from "./manualStepFrames";
import { selectManualTranscriptSegments } from "./manualTranscriptSegments";

export type ManualGenerateInput = {
	workId: string;
	requestedByUserId: UserId;
	countRegeneration?: boolean;
	feedbackManualVersionNumber?: number;
	createOnly?: boolean;
};

export type ManualGenerateResult =
	| { status: "ok"; manualId: ManualId; manualVersionNumber: number }
	| { status: "skipped"; reason: "manualExists" }
	| {
			status: "error";
			reason:
				| "noSourceMessages"
				| "noOccurrences"
				| "dailyLimitReached"
				| "stepOutsideOccurrence"
				| "noRecordingFrames"
				| "unexpectedError"
				| `document_${ManualDocumentErrorReason}`;
	  };

export type ManualGenerateDependencies = {
	sourceReader: ManualSourceReader;
	stepWriter: ManualStepWriter;
	manualRepository: ManualRepository;
	documentStore: ManualDocumentStore;
	frameSource: ManualRecordingFrameSource;
	recordingSegmentSource: ManualRecordingSegmentSource;
	recordingAudioSource: RecordingAudioSource;
	recordingSegmentTranscriber: RecordingSegmentTranscriber;
	logError: (message: string) => void;
	stepScenesEnabled?: boolean;
	consumeDailyOperation: ConsumeDailyOperation;
	manualIdGenerator: ManualIdGenerator;
	clock: ManualClock;
};

const versionWriteAttempts = 3;

const encodeBase64 = (bytes: Uint8Array): string => {
	const chunkSize = 0x8000;
	let binary = "";
	for (let index = 0; index < bytes.length; index += chunkSize) {
		binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
	}
	return btoa(binary);
};

const toManualFrame = (frame: RecordingFrame): ManualFrame => ({
	recordingId: frame.recordingId as RecordingId,
	offsetSeconds: frame.offsetSeconds,
	imageDataUrl: `data:${frame.imageMimeType};base64,${encodeBase64(frame.imageBytes)}`,
});

const readSuppliedFrames = async (
	frameSource: ManualRecordingFrameSource,
	source: ManualSource,
): Promise<ManualFrame[]> => {
	const recordingIds = [
		...new Set(source.occurrences.map((occurrence) => occurrence.recordingId)),
	];
	const offsetsByRecording = await Promise.all(
		recordingIds.map(async (recordingId) =>
			(await frameSource.listRecordingFrameOffsets({ recordingId })).map(
				(offsetSeconds) => ({ recordingId, offsetSeconds }),
			),
		),
	);
	const selected = selectManualStepFrames({
		frames: offsetsByRecording.flat(),
		occurrences: source.occurrences,
		maxFrames: maxManualStepFrames,
	});
	return Promise.all(
		selected.map(async ({ recordingId, offsetSeconds }) => {
			const imageBytes = await frameSource.readRecordingFrame({
				recordingId,
				offsetSeconds,
			});
			if (imageBytes === null)
				throw new Error(
					`Missing recording frame: ${recordingId} at ${offsetSeconds}`,
				);
			return toManualFrame({
				recordingId,
				offsetSeconds,
				imageBytes,
				imageMimeType: "image/jpeg",
			});
		}),
	);
};

const isStepOnSuppliedFrame = (
	step: ManualStepDraft["steps"][number],
	frames: ManualFrame[],
): boolean =>
	step.sceneRecordingId === null || step.sceneRecordingOffsetSeconds === null
		? true
		: frames.some(
				(frame) =>
					frame.recordingId === step.sceneRecordingId &&
					frame.offsetSeconds === step.sceneRecordingOffsetSeconds,
			);

const isStepInsideOccurrences = (
	step: ManualStepDraft["steps"][number],
	source: ManualSource,
): boolean =>
	step.sceneRecordingId === null || step.sceneRecordingOffsetSeconds === null
		? true
		: source.occurrences.some(
				(occurrence) =>
					occurrence.recordingId === step.sceneRecordingId &&
					(step.sceneRecordingOffsetSeconds as number) >=
						occurrence.startOffsetSeconds &&
					(step.sceneRecordingOffsetSeconds as number) <=
						occurrence.endOffsetSeconds,
			);

const isStepSharingFrame = (
	step: ManualStepDraft["steps"][number],
	earlierSteps: Array<
		Pick<
			ManualStepDraft["steps"][number],
			"sceneRecordingId" | "sceneRecordingOffsetSeconds"
		>
	>,
): boolean =>
	step.sceneRecordingId === null || step.sceneRecordingOffsetSeconds === null
		? false
		: earlierSteps.some(
				(earlierStep) =>
					earlierStep.sceneRecordingId === step.sceneRecordingId &&
					earlierStep.sceneRecordingOffsetSeconds ===
						step.sceneRecordingOffsetSeconds,
			);

const findUnusedFrameForStep = (
	step: ManualStepDraft["steps"][number],
	source: ManualSource,
	frames: ManualFrame[],
	keptFrames: Array<
		Pick<
			ManualStepDraft["steps"][number],
			"sceneRecordingId" | "sceneRecordingOffsetSeconds"
		>
	>,
): ManualFrame | undefined => {
	const occurrence = source.occurrences.find(
		(candidate) =>
			candidate.recordingId === step.sceneRecordingId &&
			step.sceneRecordingOffsetSeconds !== null &&
			step.sceneRecordingOffsetSeconds >= candidate.startOffsetSeconds &&
			step.sceneRecordingOffsetSeconds <= candidate.endOffsetSeconds,
	);
	return frames.find(
		(frame) =>
			occurrence !== undefined &&
			frame.recordingId === occurrence.recordingId &&
			frame.offsetSeconds >= occurrence.startOffsetSeconds &&
			frame.offsetSeconds <= occurrence.endOffsetSeconds &&
			!keptFrames.some(
				(keptFrame) =>
					keptFrame.sceneRecordingId === frame.recordingId &&
					keptFrame.sceneRecordingOffsetSeconds === frame.offsetSeconds,
			),
	);
};

const readSuppliedTranscripts = async (
	dependencies: Pick<
		ManualGenerateDependencies,
		| "recordingSegmentSource"
		| "recordingAudioSource"
		| "recordingSegmentTranscriber"
	>,
	source: ManualSource,
): Promise<ManualSource["transcripts"]> => {
	const transcripts: NonNullable<ManualSource["transcripts"]> = [];
	const failures: string[] = [];
	const recordingIds = [
		...new Set(source.occurrences.map((occurrence) => occurrence.recordingId)),
	];
	for (const recordingId of recordingIds) {
		const segments =
			await dependencies.recordingSegmentSource.listSegments(recordingId);
		const selectedSegments = selectManualTranscriptSegments({
			segments,
			occurrences: source.occurrences.filter(
				(occurrence) => occurrence.recordingId === recordingId,
			),
		});
		if (selectedSegments.length === 0) continue;
		const selectedSegmentSequenceNumbers = selectedSegments.map(
			(segment) => segment.segmentSequenceNumber,
		);
		let audioSegments: Awaited<
			ReturnType<RecordingAudioSource["readRecordingSegments"]>
		>;
		try {
			audioSegments =
				await dependencies.recordingAudioSource.readRecordingSegments(
					recordingId,
					selectedSegmentSequenceNumbers,
				);
		} catch {
			for (const segmentSequenceNumber of selectedSegmentSequenceNumbers)
				failures.push(
					`recording ${recordingId}, segment ${segmentSequenceNumber}: missing recording audio`,
				);
			continue;
		}
		for (const segment of selectedSegments) {
			const audio = audioSegments.find(
				(audioSegment) =>
					audioSegment.segmentSequenceNumber === segment.segmentSequenceNumber,
			);
			if (audio === undefined) {
				failures.push(
					`recording ${recordingId}, segment ${segment.segmentSequenceNumber}: missing recording audio`,
				);
				continue;
			}
			try {
				const text =
					await dependencies.recordingSegmentTranscriber.transcribeRecordingSegment(
						audio,
					);
				transcripts.push({
					recordingId,
					startOffsetSeconds: segment.startOffsetSeconds,
					endOffsetSeconds: segment.endOffsetSeconds,
					text,
				});
			} catch {
				failures.push(
					`recording ${recordingId}, segment ${segment.segmentSequenceNumber}: transcription failed`,
				);
			}
		}
	}
	if (failures.length > 0)
		throw new Error(`Manual transcript failures: ${failures.join("; ")}`);
	return transcripts.sort(
		(left, right) => left.startOffsetSeconds - right.startOffsetSeconds,
	);
};

export const manualGenerate =
	(dependencies: ManualGenerateDependencies) =>
	async (input: ManualGenerateInput): Promise<ManualGenerateResult> => {
		const stepScenesEnabled = dependencies.stepScenesEnabled === true;
		const source = await dependencies.sourceReader.readManualSource({
			workId: input.workId,
		});
		if (source.messages.length === 0) {
			return { status: "error", reason: "noSourceMessages" };
		}
		if (source.occurrences.length === 0) {
			return { status: "error", reason: "noOccurrences" };
		}

		const occurredAt = dependencies.clock.now();
		const existingManual =
			await dependencies.manualRepository.findManualByWorkId({
				workId: input.workId,
			});
		if (existingManual && input.createOnly === true) {
			return { status: "skipped", reason: "manualExists" };
		}
		const frames = stepScenesEnabled
			? await readSuppliedFrames(dependencies.frameSource, source)
			: undefined;
		if (frames !== undefined && frames.length === 0) {
			return { status: "error", reason: "noRecordingFrames" };
		}

		if (existingManual && input.countRegeneration !== false) {
			const consumed = await dependencies.consumeDailyOperation({
				userId: input.requestedByUserId,
				operation: "regenerateManual",
				occurredAt,
			});
			if (consumed.status === "limitReached") {
				return { status: "error", reason: "dailyLimitReached" };
			}
		}

		const transcripts = stepScenesEnabled
			? await readSuppliedTranscripts(dependencies, source)
			: undefined;
		const sceneSource: ManualSource = stepScenesEnabled
			? { ...source, frames, transcripts }
			: source;

		const manual: Manual = existingManual ?? {
			manualId: dependencies.manualIdGenerator.generateManualId(),
			workId: input.workId,
			voiceReuseAllowed: false,
		};
		let manualId = manual.manualId as ManualId;
		let initialVersions = existingManual
			? await dependencies.manualRepository.listManualVersionsByManualId({
					manualId,
				})
			: [];

		let feedbackTexts: string[] = [];
		if (existingManual && input.feedbackManualVersionNumber !== undefined) {
			const feedbackVersionNumber = input.feedbackManualVersionNumber;
			const feedbacksByVersion = await Promise.all(
				initialVersions
					.filter(
						(version) => version.manualVersionNumber <= feedbackVersionNumber,
					)
					.sort((a, b) => a.manualVersionNumber - b.manualVersionNumber)
					.map((version) =>
						dependencies.manualRepository.listManualFeedbacksByVersion({
							manualId,
							manualVersionNumber: version.manualVersionNumber,
						}),
					),
			);
			feedbackTexts = feedbacksByVersion
				.flat()
				.map((feedback) => feedback.feedbackText);
		}
		let draft = await dependencies.stepWriter.writeManualStepDraft({
			...sceneSource,
			feedbackTexts,
		});
		const hasStepOutsideOccurrence = draft.steps.some(
			(step) => !isStepInsideOccurrences(step, source),
		);
		const hasStepWithoutSuppliedFrame =
			stepScenesEnabled &&
			frames !== undefined &&
			draft.steps.some((step) => !isStepOnSuppliedFrame(step, frames));
		const hasStepSharingFrame =
			stepScenesEnabled &&
			draft.steps.some((step, index) =>
				isStepSharingFrame(step, draft.steps.slice(0, index)),
			);
		if (
			hasStepOutsideOccurrence ||
			hasStepWithoutSuppliedFrame ||
			hasStepSharingFrame
		) {
			const rejectedSteps = draft.steps.filter(
				(step, index) =>
					!isStepInsideOccurrences(step, source) ||
					(stepScenesEnabled &&
						frames !== undefined &&
						!isStepOnSuppliedFrame(step, frames)) ||
					(stepScenesEnabled &&
						isStepSharingFrame(step, draft.steps.slice(0, index))),
			);
			draft = await dependencies.stepWriter.writeManualStepDraft({
				...sceneSource,
				feedbackTexts,
				rejectedSteps,
			});
			if (
				draft.steps.some((step) => !isStepInsideOccurrences(step, source)) ||
				(stepScenesEnabled &&
					frames !== undefined &&
					draft.steps.some((step) => !isStepOnSuppliedFrame(step, frames)))
			)
				return { status: "error", reason: "stepOutsideOccurrence" };
		}
		if (stepScenesEnabled) {
			const keptFrames: Array<{
				sceneRecordingId: ManualStepDraft["steps"][number]["sceneRecordingId"];
				sceneRecordingOffsetSeconds: ManualStepDraft["steps"][number]["sceneRecordingOffsetSeconds"];
			}> = [];
			draft = {
				...draft,
				steps: draft.steps.map((step) => {
					const sharesKeptFrame = isStepSharingFrame(step, keptFrames);
					if (!sharesKeptFrame) {
						if (
							step.sceneRecordingId !== null &&
							step.sceneRecordingOffsetSeconds !== null
						)
							keptFrames.push(step);
						return step;
					}
					const unusedFrame = findUnusedFrameForStep(
						step,
						source,
						frames ?? [],
						keptFrames,
					);
					if (unusedFrame !== undefined) {
						keptFrames.push({
							sceneRecordingId: unusedFrame.recordingId,
							sceneRecordingOffsetSeconds: unusedFrame.offsetSeconds,
						});
						return {
							...step,
							sceneRecordingId: unusedFrame.recordingId,
							sceneRecordingOffsetSeconds: unusedFrame.offsetSeconds,
						};
					}
					return {
						...step,
						sceneRecordingId: null,
						sceneRecordingOffsetSeconds: null,
					};
				}),
			};
		}

		const initialDocument = createManualDocument({
			manualId,
			manualVersionNumber: appendManualVersion(
				initialVersions,
				manualId,
				occurredAt,
			).manualVersionNumber,
			...draft,
			stepScenesEnabled,
		});
		if (initialDocument.status === "error") {
			return {
				status: "error",
				reason: `document_${initialDocument.reason}`,
			};
		}

		if (!existingManual) {
			try {
				await dependencies.manualRepository.saveManual(manual);
			} catch (error) {
				const createdByAnotherRun =
					await dependencies.manualRepository.findManualByWorkId({
						workId: input.workId,
					});
				if (createdByAnotherRun && input.createOnly === true)
					return { status: "skipped", reason: "manualExists" };
				if (createdByAnotherRun) {
					manualId = createdByAnotherRun.manualId as ManualId;
					initialVersions =
						await dependencies.manualRepository.listManualVersionsByManualId({
							manualId,
						});
				}
				if (!createdByAnotherRun) throw error;
			}
		}

		let versionNumbers = initialVersions;
		let version: ManualVersion | null = null;
		let document: ReturnType<typeof createManualDocument> | null = null;
		for (let attempt = 1; version === null; attempt += 1) {
			const nextVersion = appendManualVersion(
				versionNumbers,
				manualId,
				occurredAt,
			);
			const nextDocument = createManualDocument({
				manualId,
				manualVersionNumber: nextVersion.manualVersionNumber,
				...draft,
				stepScenesEnabled,
			});
			if (nextDocument.status === "error") {
				return {
					status: "error",
					reason: `document_${nextDocument.reason}`,
				};
			}
			try {
				await dependencies.manualRepository.saveManualVersion({
					...nextVersion,
					artifactKinds: ["document"],
				});
				version = nextVersion;
				document = nextDocument;
			} catch (error) {
				if (attempt >= versionWriteAttempts) throw error;
				versionNumbers =
					await dependencies.manualRepository.listManualVersionsByManualId({
						manualId,
					});
			}
		}
		if (document === null || document.status !== "ok")
			throw new Error("manual document was not created");

		await dependencies.documentStore.saveManualDocument({
			manualId,
			manualVersionNumber: version.manualVersionNumber,
			document: document.document,
		});

		return {
			status: "ok",
			manualId,
			manualVersionNumber: version.manualVersionNumber,
		};
	};
