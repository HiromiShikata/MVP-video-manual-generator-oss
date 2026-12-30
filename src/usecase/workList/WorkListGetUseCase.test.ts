import { describe, expect, it, vi } from "vitest";
import type { Recording } from "@/domain/recording/Recording";
import type { User } from "@/domain/user/User";
import { WorkListGetUseCase } from "./WorkListGetUseCase";
import type { WorkListRepository } from "./workListPorts";

const viewer: User = {
	userId: "viewer" as User["userId"],
	tenantId: "tenant-a" as User["tenantId"],
	displayName: "経理責任者",
	loginEmail: "viewer@example.test",
	roleIds: [],
	userOrganizationPositions: [
		{ userId: "viewer", organizationId: "org-a", positionId: "senior" },
	],
	userOrganizations: [],
	accountStatus: "active",
};

const recorder = (
	input: Partial<User> & Pick<User, "userId" | "tenantId">,
): User => ({
	...viewer,
	...input,
	displayName: input.displayName ?? input.userId,
	loginEmail: `${input.userId}@example.test`,
	roleIds: [],
	userOrganizationPositions: input.userOrganizationPositions ?? [],
});

const recording = (
	recordingId: string,
	recorderUserId: string,
	startedAt: string,
	status: Recording["recordingStatus"] = "saved",
): Recording => ({
	recordingId: recordingId as Recording["recordingId"],
	recorderUserId: recorderUserId as Recording["recorderUserId"],
	startedAt,
	stoppedAt: status === "saved" ? startedAt : null,
	recordingStatus: status,
});

const dependencies = (repository: Partial<WorkListRepository> = {}) => {
	const users = [
		viewer,
		recorder({
			userId: "junior" as User["userId"],
			tenantId: viewer.tenantId,
			userOrganizationPositions: [
				{
					userId: "junior" as User["userId"],
					organizationId: "org-a",
					positionId: "junior",
				},
			],
		}),
		recorder({
			userId: "other-tenant" as User["userId"],
			tenantId: "tenant-b" as User["tenantId"],
		}),
	];
	return {
		workListRepository: {
			readLatestWorkAnalysis: vi.fn().mockResolvedValue(null),
			listManualStatusesByWorkName: vi.fn().mockResolvedValue([]),
			...repository,
		},
		recordingRepository: {
			listRecordingsByRecorderUserIds: vi.fn().mockResolvedValue([]),
			listAllRecordings: vi.fn().mockResolvedValue([]),
			findRecordingById: vi.fn(),
			save: vi.fn(),
		},
		userDirectory: {
			findUserById: vi.fn(
				async (userId: User["userId"]) =>
					users.find((user) => user.userId === userId) ?? null,
			),
			listUsersByTenantId: vi.fn(async () =>
				users.filter((user) => user.tenantId === viewer.tenantId),
			),
			listPositionsByTenantId: vi.fn().mockResolvedValue([
				{ positionId: "senior", tenantId: viewer.tenantId, positionRank: 2 },
				{ positionId: "junior", tenantId: viewer.tenantId, positionRank: 1 },
			]),
			listRolesByTenantId: vi.fn().mockResolvedValue([]),
			listSuperUserRoles: vi.fn().mockResolvedValue([]),
		},
	};
};

describe("WorkListGetUseCase", () => {
	it("forbids an inactive viewer before reading work data", async () => {
		const deps = dependencies();
		const result = await WorkListGetUseCase(deps)({
			...viewer,
			accountStatus: "stopped",
		});

		expect(result).toEqual({ status: "forbidden" });
		expect(
			deps.workListRepository.readLatestWorkAnalysis,
		).not.toHaveBeenCalled();
	});

	it("counts distinct JST days of saved recordings in the viewer tenant while pending", async () => {
		const deps = dependencies();
		deps.recordingRepository.listRecordingsByRecorderUserIds.mockResolvedValue([
			recording("r1", "viewer", "2026-12-20T14:59:59Z"),
			recording("r2", "junior", "2026-12-21T14:00:00Z"),
			recording("r3", "junior", "2026-12-21T15:00:00Z"),
			recording("r4", "viewer", "2026-12-22T14:00:00Z", "failed"),
		]);

		expect(await WorkListGetUseCase(deps)(viewer)).toEqual({
			status: "pending",
			recordedDayCount: 3,
			requiredDayCount: 3,
		});
	});

	it("counts recordings across UTC dates as one JST calendar day while pending", async () => {
		const deps = dependencies();
		deps.recordingRepository.listRecordingsByRecorderUserIds.mockResolvedValue([
			recording("r1", "viewer", "2026-12-22T16:00:00Z"),
			recording("r2", "junior", "2026-12-23T01:00:00Z"),
		]);

		expect(await WorkListGetUseCase(deps)(viewer)).toEqual({
			status: "pending",
			recordedDayCount: 1,
			requiredDayCount: 3,
		});
	});

	it("returns visible work rows, worker labels, summaries, statuses and ordering", async () => {
		const deps = dependencies({
			readLatestWorkAnalysis: vi.fn().mockResolvedValue({
				workAnalysis: {
					workAnalysisId: "analysis-2",
					tenantId: viewer.tenantId,
					analyzedAt: "2026-12-23T09:00:00Z",
					analyzedRecordingDayCount: 4,
				},
				works: [
					{
						workId: "work-a",
						workAnalysisId: "analysis-2",
						workName: "支払処理",
						dailyOccurrenceCount: 2,
						dailyTimeSpentSeconds: 30,
					},
					{
						workId: "work-b",
						workAnalysisId: "analysis-2",
						workName: "請求処理",
						dailyOccurrenceCount: 1,
						dailyTimeSpentSeconds: 20,
					},
					{
						workId: "work-hidden",
						workAnalysisId: "analysis-2",
						workName: "非表示処理",
						dailyOccurrenceCount: 1,
						dailyTimeSpentSeconds: 10,
					},
				],
				occurrences: [
					{
						workId: "work-a",
						recordingId: "own",
						workerUserId: "viewer",
						startOffsetSeconds: 0,
						endOffsetSeconds: 30,
					},
					{
						workId: "work-a",
						recordingId: "junior-recording",
						workerUserId: "junior",
						startOffsetSeconds: 0,
						endOffsetSeconds: 20,
					},
					{
						workId: "work-a",
						recordingId: "other-recording",
						workerUserId: "other-tenant",
						startOffsetSeconds: 0,
						endOffsetSeconds: 90,
					},
					{
						workId: "work-b",
						recordingId: "junior-recording",
						workerUserId: "junior",
						startOffsetSeconds: 0,
						endOffsetSeconds: 40,
					},
					{
						workId: "work-hidden",
						recordingId: "other-recording",
						workerUserId: "other-tenant",
						startOffsetSeconds: 0,
						endOffsetSeconds: 10,
					},
				],
				workUserStatistics: [
					{
						workId: "work-a",
						workName: "支払処理",
						workerUserId: "viewer",
						dailyOccurrenceCount: 0.5,
						dailyTimeSpentSeconds: 7.5,
						workingTimeSharePercent: 5,
					},
					{
						workId: "work-a",
						workName: "支払処理",
						workerUserId: "junior",
						dailyOccurrenceCount: 0.25,
						dailyTimeSpentSeconds: 5,
						workingTimeSharePercent: 20,
					},
					{
						workId: "work-a",
						workName: "支払処理",
						workerUserId: "other-tenant",
						dailyOccurrenceCount: 9,
						dailyTimeSpentSeconds: 900,
						workingTimeSharePercent: 90,
					},
					{
						workId: "work-b",
						workName: "請求処理",
						workerUserId: "junior",
						dailyOccurrenceCount: 0.25,
						dailyTimeSpentSeconds: 10,
						workingTimeSharePercent: 40,
					},
				],
			}),
			listManualStatusesByWorkName: vi.fn().mockResolvedValue([
				{ workName: "支払処理", manualStatus: "creating" },
				{ workName: "請求処理", manualStatus: "available" },
			]),
		});
		deps.recordingRepository.listRecordingsByRecorderUserIds.mockResolvedValue([
			recording("own", "viewer", "2026-12-23T00:00:00Z"),
			recording("junior-recording", "junior", "2026-12-23T00:00:00Z"),
		]);

		expect(await WorkListGetUseCase(deps)(viewer)).toEqual({
			status: "analyzed",
			analyzedAt: "2026-12-23T09:00:00Z",
			analyzedRecordingDayCount: 4,
			recorderCount: 2,
			rows: [
				{
					workId: "work-b",
					workName: "請求処理",
					dailyOccurrenceCount: 0.25,
					dailyTimeSpentSeconds: 10,
					manualStatus: "available",
					userStatistics: [
						{
							userId: "junior",
							userDisplayName: "junior",
							dailyOccurrenceCount: 0.25,
							dailyTimeSpentSeconds: 10,
							workingTimeSharePercent: 40,
						},
					],
				},
				{
					workId: "work-a",
					workName: "支払処理",
					dailyOccurrenceCount: 0.75,
					dailyTimeSpentSeconds: 12.5,
					manualStatus: "creating",
					userStatistics: [
						{
							userId: "viewer",
							userDisplayName: "経理責任者",
							dailyOccurrenceCount: 0.5,
							dailyTimeSpentSeconds: 7.5,
							workingTimeSharePercent: 5,
						},
						{
							userId: "junior",
							userDisplayName: "junior",
							dailyOccurrenceCount: 0.25,
							dailyTimeSpentSeconds: 5,
							workingTimeSharePercent: 20,
						},
					],
				},
			],
		});
	});
});
