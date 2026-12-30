import type { UserId } from "../../domain/shared/ids";
import { toJstCalendarDate } from "../../domain/shared/toJstCalendarDate";
import type {
	RecordingRepository,
	UserDirectory,
} from "../../domain/usecase/ports";
import { recordingList } from "../../domain/usecase/recording-list";
import type { User } from "../../domain/user/User";
import { filterWorkOccurrencesForViewer } from "../../domain/workAnalysis/filterWorkOccurrencesForViewer";
import type { WorkListRepository } from "./workListPorts";

export type WorkListGetResult =
	| { status: "forbidden" }
	| { status: "pending"; recordedDayCount: number; requiredDayCount: 3 }
	| {
			status: "analyzed";
			analyzedAt: string;
			analyzedRecordingDayCount: number;
			recorderCount: number;
			rows: Array<{
				workId: string;
				workName: string;
				dailyOccurrenceCount: number;
				dailyTimeSpentSeconds: number;
				userStatistics: Array<{
					userId: string;
					userDisplayName: string;
					dailyOccurrenceCount: number;
					dailyTimeSpentSeconds: number;
					workingTimeSharePercent: number;
				}>;
				manualStatus: "none" | "creating" | "available";
			}>;
	  };

export const WorkListGetUseCase =
	(dependencies: {
		workListRepository: WorkListRepository;
		recordingRepository: RecordingRepository;
		userDirectory: UserDirectory;
		featureFlags?: ReadonlySet<string>;
	}) =>
	async (viewer: User): Promise<WorkListGetResult> => {
		if (viewer.accountStatus !== "active") return { status: "forbidden" };

		const snapshot =
			await dependencies.workListRepository.readLatestWorkAnalysis(
				viewer.tenantId,
			);
		if (snapshot === null) {
			const users = await dependencies.userDirectory.listUsersByTenantId(
				viewer.tenantId,
			);
			const recorderUserIds = users.map((user) => user.userId);
			if (!recorderUserIds.includes(viewer.userId))
				recorderUserIds.push(viewer.userId);
			const recordings =
				await dependencies.recordingRepository.listRecordingsByRecorderUserIds(
					recorderUserIds,
				);
			const recordedDays = new Set<string>();
			for (const recording of recordings) {
				if (recording.recordingStatus !== "saved") continue;
				const calendarDate = toJstCalendarDate(recording.startedAt);
				if (calendarDate.status === "ok")
					recordedDays.add(calendarDate.jstCalendarDate);
			}
			return {
				status: "pending",
				recordedDayCount: recordedDays.size,
				requiredDayCount: 3,
			};
		}

		const visibleRecordings = await recordingList(
			{
				recordingRepository: dependencies.recordingRepository,
				userDirectory: dependencies.userDirectory,
			},
			viewer,
			dependencies.featureFlags,
		);
		const visibleOccurrences = filterWorkOccurrencesForViewer({
			occurrences: snapshot.occurrences,
			visibleRecordingIds: visibleRecordings.map(
				(recording) => recording.recordingId,
			),
		});
		const visibleWorkerIdsByWorkId = new Map<string, Set<string>>();
		for (const occurrence of visibleOccurrences) {
			const workerIds =
				visibleWorkerIdsByWorkId.get(occurrence.workId) ?? new Set<string>();
			workerIds.add(occurrence.workerUserId);
			visibleWorkerIdsByWorkId.set(occurrence.workId, workerIds);
		}
		const statuses =
			await dependencies.workListRepository.listManualStatusesByWorkName(
				viewer.tenantId,
			);
		const statusByWorkName = new Map(
			statuses.map((status) => [status.workName, status.manualStatus]),
		);
		const rows: Extract<WorkListGetResult, { status: "analyzed" }>["rows"] = [];
		for (const work of snapshot.works) {
			const visibleWorkerIds = visibleWorkerIdsByWorkId.get(work.workId);
			if (visibleWorkerIds === undefined) continue;
			const statistics = [];
			for (const statistic of snapshot.workUserStatistics) {
				if (
					statistic.workId !== work.workId ||
					!visibleWorkerIds.has(statistic.workerUserId)
				)
					continue;
				const user = await dependencies.userDirectory.findUserById(
					statistic.workerUserId as UserId,
				);
				if (user === null) continue;
				statistics.push({
					userId: statistic.workerUserId,
					userDisplayName: user.displayName,
					dailyOccurrenceCount: statistic.dailyOccurrenceCount,
					dailyTimeSpentSeconds: statistic.dailyTimeSpentSeconds,
					workingTimeSharePercent: statistic.workingTimeSharePercent,
				});
			}
			rows.push({
				workId: work.workId,
				workName: work.workName,
				dailyOccurrenceCount: statistics.reduce(
					(totalDailyOccurrenceCount, statistic) =>
						totalDailyOccurrenceCount + statistic.dailyOccurrenceCount,
					0,
				),
				dailyTimeSpentSeconds: statistics.reduce(
					(totalDailyTimeSpentSeconds, statistic) =>
						totalDailyTimeSpentSeconds + statistic.dailyTimeSpentSeconds,
					0,
				),
				userStatistics: statistics,
				manualStatus: statusByWorkName.get(work.workName) ?? "none",
			});
		}
		rows.sort(
			(first, second) =>
				Math.max(
					...second.userStatistics.map(
						(statistic) => statistic.workingTimeSharePercent,
					),
					0,
				) -
				Math.max(
					...first.userStatistics.map(
						(statistic) => statistic.workingTimeSharePercent,
					),
					0,
				),
		);
		return {
			status: "analyzed",
			analyzedAt: snapshot.workAnalysis.analyzedAt,
			analyzedRecordingDayCount:
				snapshot.workAnalysis.analyzedRecordingDayCount,
			recorderCount: new Set(
				visibleOccurrences.map((occurrence) => occurrence.workerUserId),
			).size,
			rows,
		};
	};
