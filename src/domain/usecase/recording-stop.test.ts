import { describe, expect, it, vi } from "vitest";
import type { Recording } from "../recording/Recording";
import type { RecordingId, TenantId, UserId } from "../shared/ids";
import type { User } from "../user/User";
import { recordingStop } from "./recording-stop";

const user = (userId = "recorder"): User => ({
	userId: userId as UserId,
	tenantId: "tenant" as TenantId,
	displayName: userId,
	loginEmail: `${userId}@example.com`,
	roleIds: [],
	userOrganizationPositions: [],
	userOrganizations: [],
	accountStatus: "active",
});
const base: Recording = {
	recordingId: "recording" as RecordingId,
	recorderUserId: "recorder" as UserId,
	startedAt: "2026-12-23T00:00:00Z",
	recordingStatus: "recording",
	stoppedAt: null,
};

describe("recordingStop", () => {
	it.each([
		{
			name: "unknown recording",
			recording: null,
			viewer: user(),
			expected: { status: "error", reason: "notFound" },
		},
		{
			name: "non-recorder",
			recording: base,
			viewer: user("other"),
			expected: { status: "error", reason: "notRecorder" },
		},
		{
			name: "already saved",
			recording: {
				...base,
				recordingStatus: "saved",
				stoppedAt: "2026-12-23T01:00:00Z",
			},
			viewer: user(),
			expected: { status: "error", reason: "notRecording" },
		},
	])("returns $name", async ({ recording, viewer, expected }) => {
		const result = await recordingStop(
			{
				recordingRepository: {
					listAllRecordings: vi.fn().mockResolvedValue([]),
					findRecordingById: vi.fn().mockResolvedValue(recording),
					save: vi.fn(),
					listRecordingsByRecorderUserIds: vi.fn(),
				},
				recordingSegmentRepository: {
					listSegments: vi.fn().mockResolvedValue([]),
					saveSegment: vi.fn(),
				},
				clock: () => new Date("2026-12-23T01:00:00Z"),
			},
			viewer,
			{ recordingId: "recording" as RecordingId, expectedSegmentCount: 0 },
		);
		expect(result).toEqual(expected);
	});

	it("saves the recording with the clock timestamp", async () => {
		const save = vi.fn();
		const result = await recordingStop(
			{
				recordingRepository: {
					listAllRecordings: vi.fn().mockResolvedValue([]),
					findRecordingById: vi.fn().mockResolvedValue(base),
					save,
					listRecordingsByRecorderUserIds: vi.fn(),
				},
				recordingSegmentRepository: {
					listSegments: vi.fn().mockResolvedValue(segmentsOf([1, 2])),
					saveSegment: vi.fn(),
				},
				clock: () => new Date("2026-12-23T01:00:00Z"),
			},
			user(),
			{ recordingId: "recording" as RecordingId, expectedSegmentCount: 2 },
		);
		expect(result).toEqual({
			status: "ok",
			recording: {
				...base,
				recordingStatus: "saved",
				stoppedAt: "2026-12-23T01:00:00.000Z",
			},
		});
		expect(save).toHaveBeenCalledWith(
			result.status === "ok" ? result.recording : undefined,
		);
	});

	it("marks a recording with no captured segments as failed and does not save it", async () => {
		const save = vi.fn();
		const result = await recordingStop(
			{
				recordingRepository: {
					listAllRecordings: vi.fn().mockResolvedValue([]),
					findRecordingById: vi.fn().mockResolvedValue(base),
					save,
					listRecordingsByRecorderUserIds: vi.fn(),
				},
				recordingSegmentRepository: {
					listSegments: vi.fn().mockResolvedValue([]),
					saveSegment: vi.fn(),
				},
				clock: () => new Date("2026-12-23T01:00:00Z"),
			},
			user(),
			{ recordingId: "recording" as RecordingId, expectedSegmentCount: 0 },
		);
		expect(result).toEqual({ status: "error", reason: "noSegments" });
		expect(
			save.mock.calls.map(([recording]) => recording.recordingStatus),
		).toEqual(["failed"]);
	});

	it("saves a recording whose segments run contiguously from 1 as stopped", async () => {
		const save = vi.fn();
		const result = await recordingStop(
			{
				recordingRepository: {
					listAllRecordings: vi.fn().mockResolvedValue([]),
					findRecordingById: vi.fn().mockResolvedValue(base),
					save,
					listRecordingsByRecorderUserIds: vi.fn(),
				},
				recordingSegmentRepository: {
					listSegments: vi.fn().mockResolvedValue(segmentsOf([1, 2])),
					saveSegment: vi.fn(),
				},
				clock: () => new Date("2026-12-23T01:00:00Z"),
			},
			user(),
			{ recordingId: "recording" as RecordingId, expectedSegmentCount: 2 },
		);
		expect(result).toEqual({
			status: "ok",
			recording: {
				...base,
				recordingStatus: "saved",
				stoppedAt: "2026-12-23T01:00:00.000Z",
			},
		});
		expect(
			save.mock.calls.map(([recording]) => recording.recordingStatus),
		).toEqual(["saved"]);
	});

	it.each([
		{
			name: "a segment missing between 1 and 3",
			segmentSequenceNumbers: [1, 3],
			expectedSegmentCount: 3,
		},
		{
			name: "a missing segment 1",
			segmentSequenceNumbers: [2, 3],
			expectedSegmentCount: 3,
		},
		{
			name: "the last produced segment never stored",
			segmentSequenceNumbers: [1, 2],
			expectedSegmentCount: 3,
		},
	])(
		"fails the recording and never saves it as stopped when there is $name",
		async ({ segmentSequenceNumbers, expectedSegmentCount }) => {
			const save = vi.fn();
			const result = await recordingStop(
				{
					recordingRepository: {
						listAllRecordings: vi.fn().mockResolvedValue([]),
						findRecordingById: vi.fn().mockResolvedValue(base),
						save,
						listRecordingsByRecorderUserIds: vi.fn(),
					},
					recordingSegmentRepository: {
						listSegments: vi
							.fn()
							.mockResolvedValue(segmentsOf(segmentSequenceNumbers)),
						saveSegment: vi.fn(),
					},
					clock: () => new Date("2026-12-23T01:00:00Z"),
				},
				user(),
				{ recordingId: "recording" as RecordingId, expectedSegmentCount },
			);
			expect(result).toEqual({ status: "error", reason: "sequenceGap" });
			expect(
				save.mock.calls.map(([recording]) => recording.recordingStatus),
			).toEqual(["failed"]);
		},
	);
});

const segmentsOf = (segmentSequenceNumbers: number[]) =>
	segmentSequenceNumbers.map((segmentSequenceNumber) => ({
		segmentSequenceNumber,
		segmentByteSize: 1,
	}));
