import { describe, expect, it, vi } from "vitest";
import type { RecordingId, TenantId, UserId } from "@/domain/shared/ids";
import type { User } from "@/domain/user/User";
import { handleRecordingRequest } from "./recordingEndpoint";

const viewer: User = {
	userId: "user" as UserId,
	tenantId: "tenant" as TenantId,
	displayName: "User",
	loginEmail: "user@example.com",
	roleIds: [],
	userOrganizationPositions: [],
	userOrganizations: [],
	accountStatus: "active",
};
const dependencies = (resolvedViewer: User | null = viewer) => ({
	viewerResolver: vi.fn().mockResolvedValue(resolvedViewer),
	recordingRepository: {
		listAllRecordings: vi.fn().mockResolvedValue([]),
		findRecordingById: vi.fn(),
		listRecordingsByRecorderUserIds: vi.fn().mockResolvedValue([]),
		save: vi.fn(),
	},
	recordingSegmentRepository: {
		listSegments: vi.fn().mockResolvedValue([]),
		saveSegment: vi.fn(),
	},
	recordingSegmentStorage: {
		putSegmentBytes: vi.fn(),
		getSegmentBytes: vi.fn(),
	},
	recordingCaptureStorage: {
		putAudioSegment: vi.fn(),
		putFrame: vi.fn(),
	},
	userDirectory: {
		listSuperUserRoles: vi.fn().mockResolvedValue([]),
		findUserById: vi.fn().mockResolvedValue(viewer),
		listUsersByTenantId: vi.fn().mockResolvedValue([viewer]),
		listPositionsByTenantId: vi.fn().mockResolvedValue([]),
		listRolesByTenantId: vi.fn().mockResolvedValue([]),
	},
	clock: () => new Date("2026-12-23T00:00:00Z"),
	idGenerator: () => "recording" as RecordingId,
	featureFlags: new Set<string>(),
});

const json = async (response: Response) => response.json();

describe("handleRecordingRequest", () => {
	it("does not query segments once per recording when listing recordings", async () => {
		const deps = dependencies();
		const listedRecordings = ["one", "two", "three"].map((recordingId) => ({
			recordingId,
			recorderUserId: "user",
			startedAt: "2026-12-23T00:00:00Z",
			stoppedAt: "2026-12-23T01:00:00Z",
			recordingStatus: "saved" as const,
			durationSeconds: 60,
		}));
		deps.recordingRepository.listRecordingsByRecorderUserIds.mockResolvedValue(
			listedRecordings,
		);
		deps.recordingSegmentRepository.listSegments.mockResolvedValue([]);
		const response = await handleRecordingRequest(
			new Request("https://example.test/api/recordings"),
			deps,
		);
		expect(response?.status).toBe(200);
		expect(await response?.json()).toMatchObject({
			recordings: listedRecordings,
		});
		expect(deps.recordingSegmentRepository.listSegments).not.toHaveBeenCalled();
	});

	it("keeps list database lookups bounded as the number of recordings grows", async () => {
		const deps = dependencies();
		const listedRecordings = Array.from({ length: 20 }, (_, index) => ({
			recordingId: `recording-${index}`,
			recorderUserId: "user",
			startedAt: "2026-12-23T00:00:00Z",
			stoppedAt: "2026-12-23T01:00:00Z",
			recordingStatus: "saved" as const,
			recorderDisplayName: "User",
			workOccurrenceCount: 1,
		}));
		deps.recordingRepository.listRecordingsByRecorderUserIds.mockResolvedValue(
			listedRecordings,
		);
		const response = await handleRecordingRequest(
			new Request("https://example.test/api/recordings"),
			deps,
		);
		const body = await response?.json();
		expect(body.recordings).toHaveLength(20);
		expect(deps.userDirectory.findUserById).toHaveBeenCalledTimes(0);
		expect(deps.recordingSegmentRepository.listSegments).not.toHaveBeenCalled();
	});

	it("returns recorder display names and work occurrence counts in the list", async () => {
		const deps = dependencies();
		deps.recordingRepository.listAllRecordings.mockResolvedValue([
			{
				recordingId: "recording",
				recorderUserId: "user",
				startedAt: "2026-12-23T00:00:00Z",
				stoppedAt: "2026-12-23T01:00:00Z",
				recordingStatus: "saved",
			},
		]);
		deps.recordingRepository.listRecordingsByRecorderUserIds.mockResolvedValue([
			{
				recordingId: "recording",
				recorderUserId: "user",
				startedAt: "2026-12-23T00:00:00Z",
				stoppedAt: "2026-12-23T01:00:00Z",
				recordingStatus: "saved",
			},
		]);
		(
			deps.userDirectory.findUserById as ReturnType<typeof vi.fn>
		).mockResolvedValue({
			...viewer,
			displayName: "Alice",
		});
		(
			deps as typeof deps & { workOccurrenceRepository: unknown }
		).workOccurrenceRepository = {
			listByRecordingId: vi.fn().mockResolvedValue([{}, {}]),
		};
		const response = await handleRecordingRequest(
			new Request("https://example.test/api/recordings"),
			deps,
		);
		await expect(response?.json()).resolves.toEqual({
			recordings: [
				{
					recordingId: "recording",
					recorderUserId: "user",
					startedAt: "2026-12-23T00:00:00Z",
					stoppedAt: "2026-12-23T01:00:00Z",
					recordingStatus: "saved",
					recorderDisplayName: "Alice",
					workOccurrenceCount: 2,
				},
			],
		});
	});

	it("returns recorder display names and work occurrence counts in detail", async () => {
		const deps = dependencies();
		deps.recordingRepository.findRecordingById.mockResolvedValue({
			recordingId: "recording",
			recorderUserId: "user",
			startedAt: "2026-12-23T00:00:00Z",
			stoppedAt: "2026-12-23T01:00:00Z",
			recordingStatus: "saved",
		});
		(
			deps.userDirectory.findUserById as ReturnType<typeof vi.fn>
		).mockResolvedValue({
			...viewer,
			displayName: "Alice",
		});
		(
			deps as typeof deps & { workOccurrenceRepository: unknown }
		).workOccurrenceRepository = {
			listByRecordingId: vi.fn().mockResolvedValue([{}]),
		};
		const response = await handleRecordingRequest(
			new Request("https://example.test/api/recordings/recording"),
			deps,
		);
		const body = await response?.json();
		expect(body.recording).toMatchObject({
			recorderDisplayName: "Alice",
			workOccurrenceCount: 1,
		});
	});

	it("returns work occurrences for a viewer of the recording", async () => {
		const deps = dependencies();
		deps.recordingRepository.findRecordingById.mockResolvedValue({
			recordingId: "recording",
			recorderUserId: "user",
			startedAt: "2026-12-23T00:00:00Z",
			stoppedAt: "2026-12-23T01:00:00Z",
			recordingStatus: "saved",
		});
		(
			deps as typeof deps & { workOccurrenceRepository: unknown }
		).workOccurrenceRepository = {
			listByRecordingId: vi.fn().mockResolvedValue([
				{
					workId: "work-1",
					recordingId: "recording",
					workerUserId: "user",
					workName: "Review invoices",
					startOffsetSeconds: 30,
					endOffsetSeconds: 150,
				},
			]),
		};
		const response = await handleRecordingRequest(
			new Request(
				"https://example.test/api/recordings/recording/work-occurrences",
				{ method: "GET" },
			),
			deps,
		);

		expect(response?.status).toBe(200);
		expect(await json(response as Response)).toEqual([
			{
				workId: "work-1",
				recordingId: "recording",
				workerUserId: "user",
				workName: "Review invoices",
				startOffsetSeconds: 30,
				endOffsetSeconds: 150,
			},
		]);
	});

	it.each([
		{ featureFlags: new Set<string>(), expectedStatus: 404 },
		{ featureFlags: new Set(["user-edit"]), expectedStatus: 200 },
	])(
		"applies the user-edit flag to viewable organization access: $expectedStatus",
		async ({ featureFlags, expectedStatus }) => {
			const deps = dependencies({
				...viewer,
				userOrganizations: [{ userId: viewer.userId, organizationId: "org-1" }],
			});
			deps.featureFlags = featureFlags;
			deps.recordingRepository.findRecordingById.mockResolvedValue({
				recordingId: "recording",
				recorderUserId: "recorder",
				startedAt: "2026-12-23T00:00:00Z",
				stoppedAt: "2026-12-23T01:00:00Z",
				recordingStatus: "saved",
			});
			deps.userDirectory.findUserById.mockResolvedValue({
				...viewer,
				userId: "recorder" as UserId,
				userOrganizationPositions: [
					{
						userId: "recorder" as UserId,
						organizationId: "org-1",
						positionId: "pos-1",
					},
				],
			});
			(
				deps as typeof deps & { workOccurrenceRepository: unknown }
			).workOccurrenceRepository = {
				listByRecordingId: vi.fn().mockResolvedValue([]),
			};
			const response = await handleRecordingRequest(
				new Request(
					"https://example.test/api/recordings/recording/work-occurrences",
				),
				deps,
			);
			expect(response?.status).toBe(expectedStatus);
		},
	);

	it.each([
		{ name: "not found", storedRecording: null, expectedStatus: 404 },
		{
			name: "forbidden viewer",
			storedRecording: {
				recordingId: "recording",
				recorderUserId: "other",
				startedAt: "2026-12-23T00:00:00Z",
				stoppedAt: "2026-12-23T01:00:00Z",
				recordingStatus: "saved",
			},
			expectedStatus: 404,
		},
	])(
		"returns $expectedStatus for a $name recording",
		async ({ storedRecording, expectedStatus }) => {
			const deps = dependencies();
			deps.recordingRepository.findRecordingById.mockResolvedValue(
				storedRecording,
			);
			const response = await handleRecordingRequest(
				new Request(
					"https://example.test/api/recordings/recording/work-occurrences",
				),
				deps,
			);
			expect(response?.status).toBe(expectedStatus);
		},
	);
	it("starts a recording over HTTP", async () => {
		const response = await handleRecordingRequest(
			new Request("https://example.test/api/recordings", { method: "POST" }),
			dependencies(),
		);
		expect(response?.status).toBe(201);
		expect(response).not.toBeNull();
		if (response === null) throw new Error("expected a response");
		expect(await json(response)).toEqual({
			recordingId: "recording",
			startedAt: "2026-12-23T00:00:00.000Z",
		});
	});

	it("stores an uploaded segment duration and saves that duration on stop", async () => {
		const deps = dependencies();
		const storedSegments: Array<Record<string, unknown>> = [];
		deps.recordingRepository.findRecordingById.mockResolvedValue({
			recordingId: "recording",
			recorderUserId: "user",
			startedAt: "2026-12-23T00:00:00Z",
			stoppedAt: null,
			recordingStatus: "recording",
		});
		deps.recordingSegmentRepository.listSegments.mockImplementation(
			async () => storedSegments,
		);
		deps.recordingSegmentRepository.saveSegment.mockImplementation(
			async (_recordingId, segment) => {
				storedSegments.push(segment);
			},
		);

		const uploadResponse = await handleRecordingRequest(
			new Request(
				"https://example.test/api/recordings/recording/segments/1?durationSeconds=12",
				{
					method: "PUT",
					body: new Uint8Array([1, 2]),
				},
			),
			deps,
		);
		const stopResponse = await handleRecordingRequest(
			new Request("https://example.test/api/recordings/recording/stop", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ segmentCount: 1 }),
			}),
			deps,
		);

		expect(uploadResponse?.status).toBe(201);
		expect(stopResponse?.status).toBe(200);
		expect(storedSegments[0]).toMatchObject({ durationSeconds: 12 });
		const savedRecording = deps.recordingRepository.save.mock.calls.at(-1)?.[0];
		expect(savedRecording).toMatchObject({
			recordingStatus: "saved",
			durationSeconds: 12,
		});
		expect(savedRecording?.durationSeconds).toBeGreaterThan(0);
	});

	it("accepts only finite non-negative segment durations", async () => {
		const cases = [
			{ durationSeconds: "-1", expectedStatus: 400, savesSegment: false },
			{ durationSeconds: "NaN", expectedStatus: 400, savesSegment: false },
			{ durationSeconds: "Infinity", expectedStatus: 400, savesSegment: false },
			{ durationSeconds: "5", expectedStatus: 201, savesSegment: true },
		];

		for (const testCase of cases) {
			const deps = dependencies();
			const storedSegments: Array<Record<string, unknown>> = [];
			deps.recordingRepository.findRecordingById.mockResolvedValue({
				recordingId: "recording",
				recorderUserId: "user",
				startedAt: "2026-12-23T00:00:00Z",
				stoppedAt: null,
				recordingStatus: "recording",
			});
			deps.recordingSegmentRepository.saveSegment.mockImplementation(
				async (_recordingId, segment) => {
					storedSegments.push(segment);
				},
			);

			const response = await handleRecordingRequest(
				new Request(
					`https://example.test/api/recordings/recording/segments/1?durationSeconds=${testCase.durationSeconds}`,
					{ method: "PUT", body: new Uint8Array([1]) },
				),
				deps,
			);

			expect(response?.status).toBe(testCase.expectedStatus);
			if (testCase.savesSegment) {
				expect(storedSegments).toHaveLength(1);
			} else {
				expect(response).not.toBeNull();
				if (response === null) throw new Error("expected a response");
				expect(await json(response)).toEqual({
					error: "invalidDurationSeconds",
				});
				expect(storedSegments).toEqual([]);
			}
		}
	});

	it.each([
		"/api/recordings",
		"/api/recordings/recording/segments/1",
		"/api/recordings/recording/audio/1",
		"/api/recordings/recording/frames/0",
		"/api/recordings/recording/stop",
		"/api/recordings/recording",
		"/api/recordings/recording/video",
	])("returns 401 for unauthenticated %s", async (path) => {
		const response = await handleRecordingRequest(
			new Request(`https://example.test${path}`, {
				method: path.endsWith("segments/1")
					? "PUT"
					: path.endsWith("stop")
						? "POST"
						: path === "/api/recordings"
							? "POST"
							: "GET",
			}),
			dependencies(null),
		);
		expect(response?.status).toBe(401);
		expect(response).not.toBeNull();
		if (response === null) throw new Error("expected a response");
		expect(await json(response)).toEqual({ error: "unauthenticated" });
	});

	it.each([
		{ duration: "-1" },
		{ duration: "-0.5" },
		{ duration: "NaN" },
		{ duration: "Infinity" },
	])(
		"rejects an invalid segment duration $duration without storing the segment",
		async ({ duration }) => {
			const deps = dependencies();
			const storedSegments: Array<Record<string, unknown>> = [];
			deps.recordingRepository.findRecordingById.mockResolvedValue({
				recordingId: "recording",
				recorderUserId: "user",
				startedAt: "2026-12-23T00:00:00Z",
				stoppedAt: null,
				recordingStatus: "recording",
			});
			deps.recordingSegmentRepository.saveSegment.mockImplementation(
				async (_recordingId, segment) => {
					storedSegments.push(segment);
				},
			);
			const response = await handleRecordingRequest(
				new Request(
					`https://example.test/api/recordings/recording/segments/1?durationSeconds=${duration}`,
					{ method: "PUT", body: new Uint8Array([1]) },
				),
				deps,
			);
			expect(response?.status).toBe(400);
			if (response === null) throw new Error("expected a response");
			expect(await json(response)).toEqual({
				error: "invalidDurationSeconds",
			});
			expect(storedSegments).toEqual([]);
		},
	);

	it("returns null for an unknown path", async () => {
		expect(
			await handleRecordingRequest(
				new Request("https://example.test/other", { method: "GET" }),
				dependencies(),
			),
		).toBeNull();
	});

	it.each([
		{
			sequence: "zero",
			expected: { status: 400, body: { error: "invalidSequenceNumber" } },
		},
		{
			sequence: "1.5",
			expected: { status: 400, body: { error: "invalidSequenceNumber" } },
		},
	])(
		"rejects invalid segment sequence $sequence",
		async ({ sequence, expected }) => {
			const response = await handleRecordingRequest(
				new Request(
					`https://example.test/api/recordings/recording/segments/${sequence}`,
					{ method: "PUT", body: new Uint8Array([1]) },
				),
				dependencies(),
			);
			expect(response?.status).toBe(expected.status);
			expect(response).not.toBeNull();
			if (response === null) throw new Error("expected a response");
			expect(await json(response)).toEqual(expected.body);
		},
	);

	it.each([
		{
			path: "/api/recordings/recording/audio/0",
			error: "invalidSequenceNumber",
		},
		{
			path: "/api/recordings/recording/audio/1.5",
			error: "invalidSequenceNumber",
		},
		{
			path: "/api/recordings/recording/frames/-1",
			error: "invalidOffsetSeconds",
		},
		{
			path: "/api/recordings/recording/frames/1.5",
			error: "invalidOffsetSeconds",
		},
	])("rejects invalid capture path values", async ({ path, error }) => {
		const response = await handleRecordingRequest(
			new Request(`https://example.test${path}`, {
				method: "PUT",
				body: new Uint8Array([1]),
			}),
			dependencies(),
		);
		expect(response?.status).toBe(400);
		if (response === null) throw new Error("expected a response");
		expect(await json(response)).toEqual({ error });
	});

	it("stores audio and frames and returns their capture positions", async () => {
		const deps = dependencies();
		deps.recordingRepository.findRecordingById.mockResolvedValue({
			recordingId: "recording",
			recorderUserId: "user",
			startedAt: "2026-12-23T00:00:00Z",
			stoppedAt: null,
			recordingStatus: "recording",
		});
		const audioResponse = await handleRecordingRequest(
			new Request("https://example.test/api/recordings/recording/audio/12", {
				method: "PUT",
				body: new Uint8Array([1, 2]),
			}),
			deps,
		);
		const frameResponse = await handleRecordingRequest(
			new Request("https://example.test/api/recordings/recording/frames/42", {
				method: "PUT",
				body: new Uint8Array([3, 4]),
			}),
			deps,
		);
		expect(audioResponse?.status).toBe(201);
		expect(frameResponse?.status).toBe(201);
		if (audioResponse === null || frameResponse === null)
			throw new Error("expected responses");
		expect(await json(audioResponse)).toEqual({ segmentSequenceNumber: 12 });
		expect(await json(frameResponse)).toEqual({ offsetSeconds: 42 });
		expect(deps.recordingCaptureStorage.putAudioSegment).toHaveBeenCalledWith(
			"recording",
			12,
			new Uint8Array([1, 2]),
		);
		expect(deps.recordingCaptureStorage.putFrame).toHaveBeenCalledWith(
			"recording",
			42,
			new Uint8Array([3, 4]),
		);
	});

	it.each([
		{
			name: "audio sequence number",
			path: "/api/recordings/recording/audio",
			value: Number.MAX_SAFE_INTEGER,
			storageMethod: "putAudioSegment" as const,
		},
		{
			name: "frame offset seconds",
			path: "/api/recordings/recording/frames",
			value: Number.MAX_SAFE_INTEGER,
			storageMethod: "putFrame" as const,
		},
	])(
		"accepts the maximum safe integer for $name",
		async ({ path, value, storageMethod }) => {
			const deps = dependencies();
			deps.recordingRepository.findRecordingById.mockResolvedValue({
				recordingId: "recording",
				recorderUserId: "user",
				startedAt: "2026-12-23T00:00:00Z",
				stoppedAt: null,
				recordingStatus: "recording",
			});
			const response = await handleRecordingRequest(
				new Request(`https://example.test${path}/${value}`, {
					method: "PUT",
					body: new Uint8Array([1]),
				}),
				deps,
			);
			expect(response?.status).toBe(201);
			if (response === null) throw new Error("expected a response");
			expect(await json(response)).toEqual(
				storageMethod === "putAudioSegment"
					? { segmentSequenceNumber: value }
					: { offsetSeconds: value },
			);
			expect(deps.recordingCaptureStorage[storageMethod]).toHaveBeenCalledWith(
				"recording",
				value,
				new Uint8Array([1]),
			);
		},
	);

	it.each([
		{
			name: "audio sequence number",
			path: "/api/recordings/recording/audio",
			value: Number.MAX_SAFE_INTEGER + 1,
			error: "invalidSequenceNumber",
		},
		{
			name: "frame offset seconds",
			path: "/api/recordings/recording/frames",
			value: Number.MAX_SAFE_INTEGER + 1,
			error: "invalidOffsetSeconds",
		},
		{
			name: "audio sequence number",
			path: "/api/recordings/recording/audio",
			value: "10000000000000000000000",
			error: "invalidSequenceNumber",
		},
		{
			name: "frame offset seconds",
			path: "/api/recordings/recording/frames",
			value: "10000000000000000000000",
			error: "invalidOffsetSeconds",
		},
	])("rejects unsafe integers for $name", async ({ path, value, error }) => {
		const deps = dependencies();
		deps.recordingRepository.findRecordingById.mockResolvedValue({
			recordingId: "recording",
			recorderUserId: "user",
			startedAt: "2026-12-23T00:00:00Z",
			stoppedAt: null,
			recordingStatus: "recording",
		});
		const response = await handleRecordingRequest(
			new Request(`https://example.test${path}/${value}`, {
				method: "PUT",
				body: new Uint8Array([1]),
			}),
			deps,
		);
		expect(response?.status).toBe(400);
		if (response === null) throw new Error("expected a response");
		expect(await json(response)).toEqual({ error });
		expect(deps.recordingCaptureStorage.putAudioSegment).not.toHaveBeenCalled();
		expect(deps.recordingCaptureStorage.putFrame).not.toHaveBeenCalled();
	});

	it.each([
		"/api/recordings/recording/audio/1",
		"/api/recordings/recording/frames/0",
	])("rejects an empty capture body", async (path) => {
		const deps = dependencies();
		const response = await handleRecordingRequest(
			new Request(`https://example.test${path}`, { method: "PUT" }),
			deps,
		);
		expect(response?.status).toBe(400);
		if (response === null) throw new Error("expected a response");
		expect(await json(response)).toEqual({ error: "emptyBody" });
	});

	it.each([
		{
			name: "unknown recording",
			recording: null,
			status: 404,
			error: "notFound",
		},
		{
			name: "another user's recording",
			recording: {
				recordingId: "recording",
				recorderUserId: "other",
				startedAt: "2026-12-23T00:00:00Z",
				stoppedAt: null,
				recordingStatus: "recording",
			},
			status: 403,
			error: "notRecorder",
		},
		{
			name: "saved recording",
			recording: {
				recordingId: "recording",
				recorderUserId: "user",
				startedAt: "2026-12-23T00:00:00Z",
				stoppedAt: "2026-12-23T01:00:00Z",
				recordingStatus: "saved",
			},
			status: 409,
			error: "recordingNotOpen",
		},
	])(
		"maps capture authorization failure: $name",
		async ({ recording, status, error }) => {
			const deps = dependencies();
			deps.recordingRepository.findRecordingById.mockResolvedValue(recording);
			const response = await handleRecordingRequest(
				new Request("https://example.test/api/recordings/recording/frames/0", {
					method: "PUT",
					body: new Uint8Array([1]),
				}),
				deps,
			);
			expect(response?.status).toBe(status);
			if (response === null) throw new Error("expected a response");
			expect(await json(response)).toEqual({ error });
		},
	);

	it("maps segment, stop, list, detail and video outcomes to the contract", async () => {
		const deps = dependencies();
		deps.recordingRepository.findRecordingById.mockResolvedValue({
			recordingId: "recording",
			recorderUserId: "user",
			startedAt: "2026-12-23T00:00:00Z",
			stoppedAt: null,
			recordingStatus: "recording",
		});
		deps.recordingSegmentStorage.getSegmentBytes.mockResolvedValue(
			new Uint8Array([9, 8]),
		);
		const segmentResponse = await handleRecordingRequest(
			new Request("https://example.test/api/recordings/recording/segments/1", {
				method: "PUT",
				body: new Uint8Array([1, 2]),
			}),
			deps,
		);
		expect(segmentResponse?.status).toBe(201);
		deps.recordingSegmentRepository.listSegments.mockResolvedValueOnce([
			{ segmentSequenceNumber: 1, segmentByteSize: 2 },
		]);
		const stopResponse = await handleRecordingRequest(
			new Request("https://example.test/api/recordings/recording/stop", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ segmentCount: 1 }),
			}),
			deps,
		);
		expect(stopResponse?.status).toBe(200);
		const listResponse = await handleRecordingRequest(
			new Request("https://example.test/api/recordings", { method: "GET" }),
			deps,
		);
		expect(listResponse?.status).toBe(200);
		const detailResponse = await handleRecordingRequest(
			new Request("https://example.test/api/recordings/recording", {
				method: "GET",
			}),
			deps,
		);
		expect(detailResponse?.status).toBe(200);
		const noSegmentsVideoResponse = await handleRecordingRequest(
			new Request("https://example.test/api/recordings/recording/video", {
				method: "GET",
			}),
			deps,
		);
		expect(noSegmentsVideoResponse?.status).toBe(404);
		expect(noSegmentsVideoResponse).not.toBeNull();
		if (noSegmentsVideoResponse === null)
			throw new Error("expected a response");
		expect(await json(noSegmentsVideoResponse)).toEqual({
			error: "noSegments",
		});
		deps.recordingSegmentRepository.listSegments.mockResolvedValue([
			{ segmentSequenceNumber: 1, segmentByteSize: 2 },
		]);
		const videoResponse = await handleRecordingRequest(
			new Request("https://example.test/api/recordings/recording/video", {
				method: "GET",
			}),
			deps,
		);
		expect(videoResponse?.status).toBe(200);
		expect(videoResponse?.headers.get("content-type")).toBe("video/webm");
		expect(videoResponse).not.toBeNull();
		if (videoResponse === null) throw new Error("expected a response");
		expect(new Uint8Array(await videoResponse.arrayBuffer())).toEqual(
			new Uint8Array([9, 8]),
		);
	});

	it.each([
		{
			name: "already recording",
			method: "POST",
			path: "/api/recordings",
			status: 409,
			reason: "alreadyRecording",
		},
		{
			name: "stopped viewer",
			method: "POST",
			path: "/api/recordings",
			status: 403,
			reason: "viewerNotActive",
		},
		{
			name: "unknown recording",
			method: "PUT",
			path: "/api/recordings/missing/segments/1",
			status: 404,
			reason: "notFound",
		},
		{
			name: "non-recorder",
			method: "POST",
			path: "/api/recordings/recording/stop",
			status: 403,
			reason: "notRecorder",
		},
		{
			name: "saved recording",
			method: "POST",
			path: "/api/recordings/recording/stop",
			status: 409,
			reason: "notRecording",
		},
	])(
		"maps $name to its HTTP error",
		async ({ method, path, status, reason }) => {
			const deps = dependencies();
			if (reason === "viewerNotActive")
				deps.viewerResolver.mockResolvedValue({
					...viewer,
					accountStatus: "stopped",
				});
			if (reason === "alreadyRecording")
				deps.recordingRepository.listRecordingsByRecorderUserIds.mockResolvedValue(
					[
						{
							recordingId: "open",
							recorderUserId: "user",
							startedAt: "2026-12-23T00:00:00Z",
							stoppedAt: null,
							recordingStatus: "recording",
						},
					],
				);
			if (reason === "notRecorder")
				deps.recordingRepository.findRecordingById.mockResolvedValue({
					recordingId: "recording",
					recorderUserId: "other",
					startedAt: "2026-12-23T00:00:00Z",
					stoppedAt: null,
					recordingStatus: "recording",
				});
			if (reason === "notRecording")
				deps.recordingRepository.findRecordingById.mockResolvedValue({
					recordingId: "recording",
					recorderUserId: "user",
					startedAt: "2026-12-23T00:00:00Z",
					stoppedAt: "2026-12-23T01:00:00Z",
					recordingStatus: "saved",
				});
			const response = await handleRecordingRequest(
				new Request(`https://example.test${path}`, {
					method,
					body: path.endsWith("/stop")
						? JSON.stringify({ segmentCount: 0 })
						: method === "PUT"
							? new Uint8Array([1])
							: undefined,
				}),
				deps,
			);
			expect(response?.status).toBe(status);
			expect(response).not.toBeNull();
			if (response === null) throw new Error("expected a response");
			expect(await json(response)).toEqual({ error: reason });
		},
	);

	it.each([
		{ name: "a missing count", body: "{}" },
		{ name: "a negative count", body: JSON.stringify({ segmentCount: -1 }) },
		{ name: "a fractional count", body: JSON.stringify({ segmentCount: 1.5 }) },
	])("rejects a stop with $name as invalid", async ({ body }) => {
		const response = await handleRecordingRequest(
			new Request("https://example.test/api/recordings/recording/stop", {
				method: "POST",
				body,
			}),
			dependencies(),
		);
		expect(response?.status).toBe(400);
		if (response === null) throw new Error("expected a response");
		expect(await json(response)).toEqual({ error: "invalidSegmentCount" });
	});
});

describe("handleRecordingRequest upload size limits", () => {
	const halfDuplex = { duplex: "half" } as const;
	const uploadByteLimits = { videoSegment: 10, audioSegment: 8, frame: 6 };
	const dependenciesWithLimits = () => ({
		...dependencies(),
		uploadByteLimits,
	});
	const uploads = [
		{
			name: "segment",
			path: "/api/recordings/recording/segments/1?durationSeconds=12",
			method: "PUT",
			limit: uploadByteLimits.videoSegment,
		},
		{
			name: "audio",
			path: "/api/recordings/recording/audio/1",
			method: "PUT",
			limit: uploadByteLimits.audioSegment,
		},
		{
			name: "frame",
			path: "/api/recordings/recording/frames/0",
			method: "PUT",
			limit: uploadByteLimits.frame,
		},
	];
	const storageCalls = (
		deps: ReturnType<typeof dependenciesWithLimits>,
	): number[] => [
		deps.recordingSegmentStorage.putSegmentBytes.mock.calls.length,
		deps.recordingCaptureStorage.putAudioSegment.mock.calls.length,
		deps.recordingCaptureStorage.putFrame.mock.calls.length,
	];

	it.each(uploads)(
		"rejects a $name body whose declared length is over the limit before reading it",
		async ({ path, method, limit }) => {
			const deps = dependenciesWithLimits();
			const request = new Request(`https://example.test${path}`, {
				method,
				headers: { "content-length": String(limit + 1) },
				body: new Uint8Array(limit + 1),
			});
			const response = await handleRecordingRequest(request, deps);
			expect(response?.status).toBe(413);
			expect(await json(response as Response)).toEqual({
				error: "payloadTooLarge",
			});
			expect(request.bodyUsed).toBe(false);
			expect(storageCalls(deps)).toEqual([0, 0, 0]);
		},
	);

	it.each(uploads)(
		"rejects a $name body that grows past the limit without a declared length",
		async ({ path, method, limit }) => {
			const deps = dependenciesWithLimits();
			const response = await handleRecordingRequest(
				new Request(`https://example.test${path}`, {
					method,
					body: new ReadableStream<Uint8Array>({
						start(controller) {
							controller.enqueue(new Uint8Array(limit));
							controller.enqueue(new Uint8Array(1));
							controller.close();
						},
					}),
					...halfDuplex,
				}),
				deps,
			);
			expect(response?.status).toBe(413);
			expect(storageCalls(deps)).toEqual([0, 0, 0]);
		},
	);

	it.each(uploads)(
		"does not reject a $name body at exactly the limit",
		async ({ path, method, limit }) => {
			const deps = dependenciesWithLimits();
			deps.recordingRepository.findRecordingById.mockResolvedValue({
				recordingId: "recording",
				recorderUserId: "user",
				recordingStatus: "recording",
			});
			const response = await handleRecordingRequest(
				new Request(`https://example.test${path}`, {
					method,
					body: new Uint8Array(limit),
				}),
				deps,
			);
			expect(response?.status).not.toBe(413);
		},
	);
});
