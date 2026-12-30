import { describe, expect, it, vi } from "vitest";
import type { Recording } from "../recording/Recording";
import type { RecordingId, TenantId, UserId } from "../shared/ids";
import type { User } from "../user/User";
import { recordingVideoGet } from "./recording-video-get";

const viewer: User = {
	userId: "viewer" as UserId,
	tenantId: "tenant" as TenantId,
	displayName: "Viewer",
	loginEmail: "viewer@example.com",
	roleIds: [],
	userOrganizationPositions: [],
	userOrganizations: [],
	accountStatus: "active",
};
const recording: Recording = {
	recordingId: "recording" as RecordingId,
	recorderUserId: "viewer" as UserId,
	startedAt: "2026-12-23T00:00:00Z",
	recordingStatus: "saved",
	stoppedAt: "2026-12-23T01:00:00Z",
};
const webmFile = (clusterPayload: number[]): Uint8Array =>
	Uint8Array.from([
		0x1a,
		0x45,
		0xdf,
		0xa3,
		0x82,
		0x42,
		0x86,
		0x18,
		0x53,
		0x80,
		0x67,
		0x01,
		0xff,
		0xff,
		0xff,
		0xff,
		0xff,
		0xff,
		0xff,
		0x1f,
		0x43,
		0xb6,
		0x75,
		0x01,
		0xff,
		0xff,
		0xff,
		0xff,
		0xff,
		0xff,
		0xff,
		0xe7,
		0x81,
		0x00,
		0xa3,
		0x85,
		...clusterPayload,
	]);
const deps = (
	segments: Array<{ segmentSequenceNumber: number; segmentByteSize: number }>,
	bytes: Record<number, Uint8Array>,
) => ({
	recordingRepository: {
		listAllRecordings: vi.fn().mockResolvedValue([]),
		findRecordingById: vi.fn().mockResolvedValue(recording),
		listRecordingsByRecorderUserIds: vi.fn(),
		save: vi.fn(),
	},
	recordingSegmentRepository: {
		listSegments: vi.fn().mockResolvedValue(segments),
		saveSegment: vi.fn(),
	},
	recordingSegmentStorage: {
		getSegmentBytes: vi.fn(
			async (_id: RecordingId, sequence: number) => bytes[sequence] ?? null,
		),
		putSegmentBytes: vi.fn(),
	},
	userDirectory: {
		listSuperUserRoles: vi.fn().mockResolvedValue([]),
		findUserById: vi.fn().mockResolvedValue(viewer),
		listUsersByTenantId: vi.fn(),
		listPositionsByTenantId: vi.fn().mockResolvedValue([]),
		listRolesByTenantId: vi.fn().mockResolvedValue([]),
	},
});

describe("recordingVideoGet", () => {
	it.each([
		{
			name: "missing recording",
			recordingSegments: null,
			expected: { status: "error", reason: "notFound" },
		},
		{
			name: "no segments",
			recordingSegments: [],
			expected: { status: "error", reason: "noSegments" },
		},
	])("returns $name", async ({ recordingSegments, expected }) => {
		const dependencies = deps(
			recordingSegments ?? [{ segmentSequenceNumber: 1, segmentByteSize: 1 }],
			{},
		);
		if (recordingSegments === null)
			dependencies.recordingRepository.findRecordingById.mockResolvedValue(
				null,
			);
		const result = await recordingVideoGet(
			dependencies,
			viewer,
			recording.recordingId,
		);
		expect(result).toEqual(expected);
	});

	it("joins standalone stored WebM segments in ascending order", async () => {
		const firstSegment = webmFile([0x81, 0x00, 0x00, 0x80, 0x01]);
		const secondSegment = webmFile([0x81, 0x00, 0x00, 0x80, 0x02]);
		const result = await recordingVideoGet(
			deps(
				[
					{
						segmentSequenceNumber: 2,
						segmentByteSize: secondSegment.byteLength,
					},
					{
						segmentSequenceNumber: 1,
						segmentByteSize: firstSegment.byteLength,
					},
				],
				{ 1: firstSegment, 2: secondSegment },
			),
			viewer,
			recording.recordingId,
		);
		expect(result).toEqual({
			status: "ok",
			bytes: new Uint8Array([
				...firstSegment,
				0x1f,
				0x43,
				0xb6,
				0x75,
				0x01,
				0xff,
				0xff,
				0xff,
				0xff,
				0xff,
				0xff,
				0xff,
				0xe7,
				0x81,
				0x01,
				0xa3,
				0x85,
				0x81,
				0x00,
				0x00,
				0x80,
				0x02,
			]),
		});
	});

	it("returns the stored sequence number for an unreadable segment", async () => {
		const firstSegment = webmFile([0x81, 0x00, 0x00, 0x80, 0x01]);
		const secondSegment = webmFile([0x81, 0x00, 0x00, 0x80, 0x02]).slice(0, -2);
		const result = await recordingVideoGet(
			deps(
				[
					{
						segmentSequenceNumber: 1,
						segmentByteSize: firstSegment.byteLength,
					},
					{
						segmentSequenceNumber: 2,
						segmentByteSize: secondSegment.byteLength,
					},
				],
				{ 1: firstSegment, 2: secondSegment },
			),
			viewer,
			recording.recordingId,
		);

		expect(result).toEqual({
			status: "error",
			reason: "segmentUnreadable",
			segmentSequenceNumber: 2,
			byteOffset: 34,
		});
	});

	it.each([
		{
			name: "contiguous segments",
			segmentSequenceNumbers: [1, 2],
		},
		{
			name: "segments with a gap",
			segmentSequenceNumbers: [1, 3],
		},
	])(
		"returns an error instead of a partial video for a failed recording with $name",
		async ({ segmentSequenceNumbers }) => {
			const dependencies = deps(
				segmentSequenceNumbers.map((segmentSequenceNumber) => ({
					segmentSequenceNumber,
					segmentByteSize: 2,
				})),
				{
					1: new Uint8Array([1, 2]),
					2: new Uint8Array([3, 4]),
					3: new Uint8Array([5, 6]),
				},
			);
			dependencies.recordingRepository.findRecordingById.mockResolvedValue({
				...recording,
				recordingStatus: "failed",
			});
			const result = await recordingVideoGet(
				dependencies,
				viewer,
				recording.recordingId,
			);
			expect(result.status).toBe("error");
		},
	);
});
