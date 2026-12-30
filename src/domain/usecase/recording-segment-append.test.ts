import { describe, expect, it, vi } from "vitest";
import type { Recording } from "../recording/Recording";
import type { RecordingSegment } from "../recording/RecordingSegment";
import type { RecordingId, TenantId, UserId } from "../shared/ids";
import type { User } from "../user/User";
import { recordingSegmentAppend } from "./recording-segment-append";

const viewer = (userId = "recorder"): User => ({
	userId: userId as UserId,
	tenantId: "tenant" as TenantId,
	displayName: userId,
	loginEmail: `${userId}@example.com`,
	roleIds: [],
	userOrganizationPositions: [],
	userOrganizations: [],
	accountStatus: "active",
});
const openRecording: Recording = {
	recordingId: "recording" as RecordingId,
	recorderUserId: "recorder" as UserId,
	startedAt: "2026-12-23T00:00:00Z",
	recordingStatus: "recording",
	stoppedAt: null,
};
const deps = (
	recording: Recording | null,
	existing: RecordingSegment[] = [],
) => ({
	recordingRepository: {
		listAllRecordings: vi.fn().mockResolvedValue([]),
		findRecordingById: vi.fn().mockResolvedValue(recording),
		save: vi.fn(),
		listRecordingsByRecorderUserIds: vi.fn(),
	},
	recordingSegmentRepository: {
		listSegments: vi.fn().mockResolvedValue(existing),
		saveSegment: vi.fn(),
	},
	recordingSegmentStorage: {
		putSegmentBytes: vi.fn(),
		getSegmentBytes: vi.fn(),
	},
	clock: () => new Date("2026-12-23T00:30:00.000Z"),
});

describe("recordingSegmentAppend", () => {
	it.each([
		{
			name: "unknown recording",
			recording: null,
			viewer: viewer(),
			input: { segmentSequenceNumber: 1, bytes: new Uint8Array([1]) },
			expected: { status: "error", reason: "notFound" },
		},
		{
			name: "other viewer",
			recording: openRecording,
			viewer: viewer("other"),
			input: { segmentSequenceNumber: 1, bytes: new Uint8Array([1]) },
			expected: { status: "error", reason: "notRecorder" },
		},
		{
			name: "saved recording",
			recording: { ...openRecording, recordingStatus: "saved" as const },
			viewer: viewer(),
			input: { segmentSequenceNumber: 1, bytes: new Uint8Array([1]) },
			expected: { status: "error", reason: "recordingNotOpen" },
		},
		{
			name: "sequence gap",
			recording: openRecording,
			viewer: viewer(),
			input: { segmentSequenceNumber: 3, bytes: new Uint8Array([1]) },
			existing: [
				{
					segmentSequenceNumber: 1,
					segmentByteSize: 1,
					receivedAt: "2026-12-23T00:00:30.000Z",
				},
			],
			expected: { status: "error", reason: "sequenceGap" },
		},
		{
			name: "negative byte size",
			recording: openRecording,
			viewer: viewer(),
			input: {
				segmentSequenceNumber: 1,
				bytes: Object.defineProperty(
					Object.create(Uint8Array.prototype),
					"byteLength",
					{ value: -1 },
				) as Uint8Array,
			},
			expected: { status: "error", reason: "negativeByteSize" },
		},
	])(
		"handles $name",
		async ({
			recording,
			viewer: caseViewer,
			input,
			existing = [],
			expected,
		}) => {
			const result = await recordingSegmentAppend(
				deps(recording, existing),
				caseViewer,
				{ recordingId: "recording" as RecordingId, ...input },
			);
			expect(result).toMatchObject(expected);
		},
	);

	it("stores bytes before saving the exact segment metadata", async () => {
		const dependencies = deps(openRecording);
		const bytes = new Uint8Array([1, 2, 3]);
		const result = await recordingSegmentAppend(dependencies, viewer(), {
			recordingId: "recording" as RecordingId,
			segmentSequenceNumber: 1,
			bytes,
		});
		expect(result).toEqual({
			status: "ok",
			segment: {
				segmentSequenceNumber: 1,
				segmentByteSize: 3,
				receivedAt: "2026-12-23T00:30:00.000Z",
			},
		});
		expect(
			dependencies.recordingSegmentStorage.putSegmentBytes,
		).toHaveBeenCalledWith("recording", 1, bytes);
		expect(
			dependencies.recordingSegmentRepository.saveSegment,
		).toHaveBeenCalledWith("recording", {
			segmentSequenceNumber: 1,
			segmentByteSize: 3,
			receivedAt: "2026-12-23T00:30:00.000Z",
		});
	});

	it("accepts a re-sent segment that is already stored without storing it again", async () => {
		const stored: RecordingSegment = {
			segmentSequenceNumber: 1,
			segmentByteSize: 3,
			receivedAt: "2026-12-23T00:10:00.000Z",
		};
		const dependencies = deps(openRecording, [stored]);
		const result = await recordingSegmentAppend(dependencies, viewer(), {
			recordingId: "recording" as RecordingId,
			segmentSequenceNumber: 1,
			bytes: new Uint8Array([1, 2, 3]),
		});
		expect(result).toEqual({ status: "ok", segment: stored });
		expect(
			dependencies.recordingSegmentStorage.putSegmentBytes,
		).not.toHaveBeenCalled();
		expect(
			dependencies.recordingSegmentRepository.saveSegment,
		).not.toHaveBeenCalled();
	});
});
