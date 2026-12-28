import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeD1Database } from "../adapter/d1/fakeD1Database";
import type { WorkAnalysisSnapshot } from "../usecase/workAnalysis/workAnalysisPorts";
import { runDailyWorkAnalysis } from "./dailyWorkAnalysis";

const savedSnapshots = vi.hoisted(() => [] as WorkAnalysisSnapshot[]);

vi.mock("../adapter/d1/D1WorkAnalysisRepository", () => ({
	D1WorkAnalysisRepository: class {
		async saveWorkAnalysisSnapshot(snapshot: WorkAnalysisSnapshot) {
			savedSnapshots.push(snapshot);
		}
	},
}));

const scheduledTime = Date.parse("2026-12-23T20:00:00Z");
const threeDayRecordings = [
	{
		recording_id: "recording-a-1",
		recorder_user_id: "user-a",
		started_at: "2026-12-20T20:00:00Z",
		stopped_at: "2026-12-20T21:00:00Z",
		recording_status: "saved",
		interrupted: 0,
	},
	{
		recording_id: "recording-a-2",
		recorder_user_id: "user-b",
		started_at: "2026-12-21T20:00:00Z",
		stopped_at: "2026-12-21T21:00:00Z",
		recording_status: "saved",
		interrupted: 0,
	},
	{
		recording_id: "recording-a-3",
		recorder_user_id: "user-a",
		started_at: "2026-12-22T20:00:00Z",
		stopped_at: "2026-12-22T21:00:00Z",
		recording_status: "saved",
		interrupted: 0,
	},
];

const createDatabase = () =>
	fakeD1Database({
		"SELECT tenant_id, tenant_name FROM tenants ORDER BY tenant_name": [
			{ tenant_id: "tenant-a", tenant_name: "A" },
			{ tenant_id: "tenant-b", tenant_name: "B" },
		],
		"SELECT * FROM users WHERE tenant_id = ?": (values) =>
			values[0] === "tenant-a"
				? [
						{
							user_id: "user-a",
							tenant_id: "tenant-a",
							display_name: "A",
							login_email: "a@example.test",
							account_status: "active",
						},
						{
							user_id: "user-b",
							tenant_id: "tenant-a",
							display_name: "B",
							login_email: "b@example.test",
							account_status: "active",
						},
					]
				: [
						{
							user_id: "user-c",
							tenant_id: "tenant-b",
							display_name: "C",
							login_email: "c@example.test",
							account_status: "active",
						},
					],
		"SELECT recording_id, recorder_user_id, started_at, stopped_at, recording_status, interrupted FROM recordings WHERE recorder_user_id IN (?, ?)":
			threeDayRecordings,
		"SELECT recording_id, recorder_user_id, started_at, stopped_at, recording_status, interrupted FROM recordings WHERE recorder_user_id IN (?)":
			[
				{
					recording_id: "recording-b-1",
					recorder_user_id: "user-c",
					started_at: "2026-12-21T20:00:00Z",
					stopped_at: "2026-12-21T21:00:00Z",
					recording_status: "saved",
					interrupted: 0,
				},
			],
	});

const createBucket = () => ({
	list: async ({ prefix }: { prefix: string }) => ({
		objects: prefix.includes("/audio/")
			? [{ key: `${prefix}000001.webm` }]
			: [],
		truncated: false,
	}),
	get: async () => ({ arrayBuffer: async () => new Uint8Array([1]).buffer }),
});

describe("runDailyWorkAnalysis", () => {
	beforeEach(() => {
		savedSnapshots.length = 0;
		vi.restoreAllMocks();
		vi.stubGlobal("crypto", { randomUUID: vi.fn(() => "analysis-a") });
		vi.stubGlobal(
			"fetch",
			vi.fn(async (input: RequestInfo | URL) => {
				const url = String(input);
				if (url.endsWith("/audio/transcriptions"))
					return Response.json({ text: "transcript" });
				return Response.json({
					output: [
						{
							content: [
								{
									type: "output_text",
									text: JSON.stringify({
										works: [
											{
												workName: "Daily work",
												occurrences: [
													{
														recordingId: "recording-a-3",
														startOffsetSeconds: 0,
														endOffsetSeconds: 60,
													},
												],
											},
										],
									}),
								},
							],
						},
					],
				});
			}),
		);
	});

	it("analyzes eligible tenants from their own recordings and shares with previous-day recorders", async () => {
		await runDailyWorkAnalysis(
			{
				DB: createDatabase(),
				RECORDINGS: createBucket(),
				OPENAI_API_KEY: "test-key",
			} as never,
			scheduledTime,
		);

		expect(savedSnapshots).toHaveLength(1);
		expect(savedSnapshots[0]?.workAnalysis).toEqual({
			workAnalysisId: "analysis-a",
			tenantId: "tenant-a",
			analyzedAt: "2026-12-23T20:00:00.000Z",
			analyzedRecordingDayCount: 3,
		});
		expect(savedSnapshots[0]?.occurrences[0]?.recordingId).toBe(
			"recording-a-3",
		);
		expect(
			savedSnapshots[0]?.sharingRequests.map(
				(request) => request.recipientUserId,
			),
		).toEqual(["user-a"]);
		expect(vi.mocked(fetch)).toHaveBeenCalledTimes(4);
	});

	it("rejects with the collected failure and saves nothing when the eligible tenant's OpenAI call fails", async () => {
		vi.mocked(fetch).mockResolvedValue(
			new Response("upstream failure", { status: 500 }),
		);

		await expect(
			runDailyWorkAnalysis(
				{
					DB: createDatabase(),
					RECORDINGS: createBucket(),
					OPENAI_API_KEY: "test-key",
				} as never,
				scheduledTime,
			),
		).rejects.toBeInstanceOf(AggregateError);

		expect(savedSnapshots).toHaveLength(0);
	});

	it("rejects when a required binding is missing", async () => {
		await expect(
			runDailyWorkAnalysis({ DB: createDatabase() } as never, scheduledTime),
		).rejects.toThrow();
	});
});
