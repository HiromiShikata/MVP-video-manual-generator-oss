import { describe, expect, it, vi } from "vitest";
import type { Recording } from "../recording/Recording";
import type { RecordingId, TenantId, UserId } from "../shared/ids";
import type { User } from "../user/User";
import type { RecordingRepository } from "./ports";
import { recordingStart } from "./recording-start";

const viewer = (accountStatus: User["accountStatus"] = "active"): User => ({
	userId: "user-1" as UserId,
	tenantId: "tenant-1" as TenantId,
	displayName: "User 1",
	loginEmail: "user@example.com",
	roleIds: [],
	userOrganizationPositions: [],
	userOrganizations: [],
	accountStatus,
});

const recording = (
	recordingStatus: Recording["recordingStatus"],
): Recording => ({
	recordingId: "recording-1" as RecordingId,
	recorderUserId: "user-1" as UserId,
	startedAt: "2026-12-23T00:00:00.000Z",
	recordingStatus,
	stoppedAt: recordingStatus === "saved" ? "2026-12-23T01:00:00.000Z" : null,
});

describe("recordingStart", () => {
	it.each([
		{
			name: "inactive viewer",
			viewer: viewer("stopped"),
			existing: [],
			expected: { status: "error", reason: "viewerNotActive" },
		},
		{
			name: "open recording",
			viewer: viewer(),
			existing: [recording("recording")],
			expected: { status: "error", reason: "alreadyRecording" },
		},
	])("rejects $name", async ({ viewer: caseViewer, existing, expected }) => {
		const result = await recordingStart(
			{
				recordingRepository: {
					listAllRecordings: vi.fn().mockResolvedValue([]),
					listRecordingsByRecorderUserIds: vi.fn().mockResolvedValue(existing),
					save: vi.fn(),
					findRecordingById: vi.fn(),
				},
				recordingSegmentRepository: {
					listSegments: vi.fn().mockResolvedValue([]),
					saveSegment: vi.fn(),
				},
				clock: () => new Date("2026-12-23T00:05:00.000Z"),
				idGenerator: () => "new-recording" as RecordingId,
			},
			caseViewer,
		);
		expect(result).toEqual(expected);
	});

	it("creates an open recording from the clock and id", async () => {
		const save = vi.fn();
		const result = await recordingStart(
			{
				recordingRepository: {
					listAllRecordings: vi.fn().mockResolvedValue([]),
					listRecordingsByRecorderUserIds: vi.fn().mockResolvedValue([]),
					save,
					findRecordingById: vi.fn(),
				},
				recordingSegmentRepository: {
					listSegments: vi.fn().mockResolvedValue([]),
					saveSegment: vi.fn(),
				},
				clock: () => new Date("2026-12-23T02:00:00.000Z"),
				idGenerator: () => "new-recording" as RecordingId,
			},
			viewer(),
		);
		expect(result).toEqual({
			status: "ok",
			recording: {
				recordingId: "new-recording",
				recorderUserId: "user-1",
				startedAt: "2026-12-23T02:00:00.000Z",
				recordingStatus: "recording",
				stoppedAt: null,
			},
		});
		expect(save).toHaveBeenCalledWith(
			result.status === "ok" ? result.recording : undefined,
		);
	});

	it("lets only one of two interleaved starts for the same user succeed", async () => {
		const { stored, repository } = inMemoryRecordingRepository();
		let generatedIdCount = 0;
		const deps = {
			recordingRepository: repository,
			recordingSegmentRepository: {
				listSegments: vi.fn().mockResolvedValue([]),
				saveSegment: vi.fn(),
			},
			clock: () => new Date("2026-12-23T02:00:00.000Z"),
			idGenerator: () => `recording-${++generatedIdCount}` as RecordingId,
		};
		const results = await Promise.all([
			recordingStart(deps, viewer()),
			recordingStart(deps, viewer()),
		]);
		expect(results.filter((result) => result.status === "ok")).toHaveLength(1);
		expect(results).toContainEqual({
			status: "error",
			reason: "alreadyRecording",
		});
		expect(
			[...stored.values()].filter(
				(recording) => recording.recordingStatus === "recording",
			),
		).toHaveLength(1);
	});
});

const inMemoryRecordingRepository = () => {
	const stored = new Map<RecordingId, Recording>();
	const repository: RecordingRepository = {
		listAllRecordings: async () => [...stored.values()],
		save: async (recording) => {
			stored.set(recording.recordingId, recording);
		},
		findRecordingById: async (recordingId) => stored.get(recordingId) ?? null,
		listRecordingsByRecorderUserIds: async (recorderUserIds) =>
			[...stored.values()].filter((recording) =>
				recorderUserIds.includes(recording.recorderUserId),
			),
	};
	return { stored, repository };
};

describe("recordingStart with an abandoned open recording", () => {
	const openRecording = recording("recording");
	const startedRecording = (startedAt: string) => ({
		recordingId: "new-recording",
		recorderUserId: "user-1",
		startedAt,
		recordingStatus: "recording",
		stoppedAt: null,
	});

	it.each([
		{
			name: "9 minutes after the open recording started",
			now: "2026-12-23T00:09:00.000Z",
			segments: [],
			expected: {
				status: "error",
				reason: "alreadyRecording",
			},
			savedStatuses: [],
		},
		{
			name: "9 minutes after the latest segment was received",
			now: "2026-12-23T00:14:00.000Z",
			segments: [
				{
					segmentSequenceNumber: 1,
					segmentByteSize: 1,
					receivedAt: "2026-12-23T00:05:00.000Z",
				},
			],
			expected: {
				status: "error",
				reason: "alreadyRecording",
			},
			savedStatuses: [],
		},
		{
			name: "11 minutes after the latest segment was received",
			now: "2026-12-23T00:30:00.000Z",
			segments: [
				{
					segmentSequenceNumber: 1,
					segmentByteSize: 1,
					receivedAt: "2026-12-23T00:01:00.000Z",
				},
				{
					segmentSequenceNumber: 2,
					segmentByteSize: 1,
					receivedAt: "2026-12-23T00:19:00.000Z",
				},
			],
			expected: {
				status: "ok",
				recording: startedRecording("2026-12-23T00:30:00.000Z"),
			},
			savedStatuses: ["failed", "recording"],
		},
		{
			name: "exactly 10 minutes after the open recording started",
			now: "2026-12-23T00:10:00.000Z",
			segments: [],
			expected: {
				status: "error",
				reason: "alreadyRecording",
			},
			savedStatuses: [],
		},
		{
			name: "10 minutes and 1 millisecond after the open recording started",
			now: "2026-12-23T00:10:00.001Z",
			segments: [],
			expected: {
				status: "ok",
				recording: startedRecording("2026-12-23T00:10:00.001Z"),
			},
			savedStatuses: ["failed", "recording"],
		},
		{
			name: "2 hours after the open recording started",
			now: "2026-12-23T02:00:00.000Z",
			segments: [],
			expected: {
				status: "ok",
				recording: startedRecording("2026-12-23T02:00:00.000Z"),
			},
			savedStatuses: ["failed", "recording"],
		},
	])(
		"returns the expected result when the start is $name",
		async ({ now, segments, expected, savedStatuses }) => {
			const save = vi.fn();
			const result = await recordingStart(
				{
					recordingRepository: {
						listAllRecordings: vi.fn().mockResolvedValue([]),
						listRecordingsByRecorderUserIds: vi
							.fn()
							.mockResolvedValue([openRecording]),
						save,
						findRecordingById: vi.fn(),
					},
					recordingSegmentRepository: {
						listSegments: vi.fn().mockResolvedValue(segments),
						saveSegment: vi.fn(),
					},
					clock: () => new Date(now),
					idGenerator: () => "new-recording" as RecordingId,
				},
				viewer(),
			);
			expect(result).toEqual(expected);
			expect(save.mock.calls.map(([saved]) => saved.recordingStatus)).toEqual(
				savedStatuses,
			);
		},
	);
});
