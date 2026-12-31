import { describe, expect, it, vi } from "vitest";
import type { ManualDocument } from "../../../domain/manual/createManualDocument";
import type { Manual } from "../../../domain/manual/Manual";
import type { ManualVersion } from "../../../domain/manual/ManualVersion";
import type {
	ManualId,
	OrganizationId,
	PositionId,
	TenantId,
	UserId,
} from "../../../domain/shared/ids";
import type { UtcIso8601 } from "../../../domain/shared/UtcIso8601";
import type { UserDirectory } from "../../../domain/usecase/ports";
import type { User } from "../../../domain/user/User";
import { USER_EDIT_FEATURE_FLAG } from "../../../featureFlags";
import type {
	ManualDocumentStore,
	ManualGenerationFailureRepository,
	ManualLookup,
	ManualRepository,
	ManualSourceReader,
	ManualStepWriter,
	ManualVideoStore,
} from "../../../usecase/manual/manualPorts";
import type { ManualEndpointDependencies } from "./manualEndpoint";
import { handleManualRequest } from "./manualEndpoint";

const emptyUserDirectory: UserDirectory = {
	findUserById: async () => null,
	listUsersByTenantId: async () => [],
	listPositionsByTenantId: async () => [],
	listRolesByTenantId: async () => [],
	listSuperUserRoles: async () => [],
};

const manualId = "manual-1" as ManualId;
const tenantId = "tenant-1" as TenantId;
const viewerId = "user-1" as UserId;
const now = "2026-12-24T00:00:00.000Z" as UtcIso8601;
const viewer: User = {
	userId: viewerId,
	tenantId,
	displayName: "Viewer",
	loginEmail: "viewer@example.test",
	roleIds: [],
	userOrganizationPositions: [],
	userOrganizations: [],
	accountStatus: "active",
};
const manual: Manual = {
	manualId,
	workId: "work-1",
	voiceReuseAllowed: false,
};
const versions: ManualVersion[] = [
	{
		manualId,
		manualVersionNumber: 2,
		createdAt: "2026-12-24T00:00:02.000Z" as UtcIso8601,
		artifactKinds: ["video"],
	},
	{
		manualId,
		manualVersionNumber: 1,
		createdAt: "2026-12-24T00:00:01.000Z" as UtcIso8601,
		artifactKinds: ["document"],
	},
];
const document: ManualDocument = {
	manualId,
	manualVersionNumber: 2,
	prerequisites: ["Prepare"],
	completionCriteria: "Done",
	steps: [],
};

type EndpointFakes = {
	dependencies: ManualEndpointDependencies;
	viewerResolver: ReturnType<typeof vi.fn>;
	manualRepository: ManualRepository & {
		findManualByWorkId: ReturnType<typeof vi.fn>;
		listManualFeedbacksByVersion: ReturnType<typeof vi.fn>;
		listVideoEditInstructionsByVersion: ReturnType<typeof vi.fn>;
		updateVoiceReuseAllowed: ReturnType<typeof vi.fn>;
	};
	manualLookup: ManualLookup & {
		findManualById: ReturnType<typeof vi.fn>;
		findWorkTenantId: ReturnType<typeof vi.fn>;
		findManualTenantId: ReturnType<typeof vi.fn>;
	};
	manualDocumentStore: ManualDocumentStore & {
		findManualDocument: ReturnType<typeof vi.fn>;
	};
	manualVideoStore: ManualVideoStore;
	manualVideoReader: { readManualVideo: ReturnType<typeof vi.fn> };
	sourceReader: ManualSourceReader;
	stepWriter: ManualStepWriter;
	manualSummaryRepository: {
		listManualSummariesByTenantId: ReturnType<typeof vi.fn>;
	};
	manualRecordingIndex: { listRecordingIdsByWorkId: ReturnType<typeof vi.fn> };
	consumeDailyOperation: ReturnType<typeof vi.fn>;
	manualVoiceOwnerReader: { findVoiceOwnerUserId: ReturnType<typeof vi.fn> };
	manualGenerationFailureRepository: ManualGenerationFailureRepository & {
		findLatestManualGenerationFailureOccurredAt: ReturnType<typeof vi.fn>;
		listManualCreationFailuresByTenantId: ReturnType<typeof vi.fn>;
	};
};

const makeDependencies = (
	resolvedViewer: User | null = viewer,
	overrides: Record<string, unknown> = {},
): EndpointFakes => {
	const viewerResolver = vi.fn().mockResolvedValue(resolvedViewer);
	const manualLookup = {
		findManualById: vi.fn().mockResolvedValue(manual),
		findManualTenantId: vi.fn().mockResolvedValue(tenantId),
		findWorkTenantId: vi.fn().mockResolvedValue(tenantId),
	} as ManualLookup & {
		findManualById: ReturnType<typeof vi.fn>;
		findWorkTenantId: ReturnType<typeof vi.fn>;
		findManualTenantId: ReturnType<typeof vi.fn>;
	};
	const manualRepository: ManualRepository &
		Required<
			Pick<
				ManualRepository,
				"deleteManualVersion" | "updateManualVersionArtifactKinds"
			>
		> & {
			findManualByWorkId: ReturnType<typeof vi.fn>;
			listManualFeedbacksByVersion: ReturnType<typeof vi.fn>;
			listVideoEditInstructionsByVersion: ReturnType<typeof vi.fn>;
			updateVoiceReuseAllowed: ReturnType<typeof vi.fn>;
		} = {
		findManualByWorkId: vi.fn().mockResolvedValue(null),
		saveManual: vi.fn().mockResolvedValue(undefined),
		listManualVersionsByManualId: vi.fn().mockResolvedValue(versions),
		saveManualVersion: vi.fn().mockResolvedValue(undefined),
		listManualFeedbacksByVersion: vi.fn().mockResolvedValue([]),
		saveManualFeedback: vi.fn().mockResolvedValue(undefined),
		listVideoEditInstructionsByVersion: vi.fn().mockResolvedValue([]),
		saveVideoEditInstruction: vi.fn().mockResolvedValue(undefined),
		deleteManualVersion: vi.fn().mockResolvedValue(undefined),
		updateManualVersionArtifactKinds: vi.fn().mockResolvedValue(undefined),
		updateVoiceReuseAllowed: vi.fn().mockResolvedValue(undefined),
	};
	const manualDocumentStore: ManualDocumentStore & {
		findManualDocument: ReturnType<typeof vi.fn>;
	} = {
		saveManualDocument: vi.fn().mockResolvedValue(undefined),
		findManualDocument: vi.fn().mockResolvedValue(document),
	};
	const manualVideoStore: ManualVideoStore = {
		saveManualVideo: vi.fn().mockResolvedValue(undefined),
	};
	const manualVideoReader = {
		readManualVideo: vi.fn().mockResolvedValue(new Uint8Array([1, 2, 3])),
	};
	const manualSummaryRepository = {
		listManualSummariesByTenantId: vi.fn().mockResolvedValue([
			{ manualId: "manual-1", workId: "work-1", workName: "First work" },
			{ manualId: "manual-2", workId: "work-2", workName: "Second work" },
		]),
	};
	const manualRecordingIndex = {
		listRecordingIdsByWorkId: vi.fn().mockResolvedValue(["recording-1"]),
	};
	const manualVoiceOwnerReader = {
		findVoiceOwnerUserId: vi.fn().mockResolvedValue(viewerId),
	};
	const manualGenerationFailureRepository = {
		saveManualGenerationFailure: vi.fn().mockResolvedValue(undefined),
		findLatestManualGenerationFailureOccurredAt: vi
			.fn()
			.mockResolvedValue(null),
		listManualCreationFailuresByTenantId: vi.fn().mockResolvedValue([]),
	};
	const consumeDailyOperation = vi.fn().mockResolvedValue({
		status: "counted",
		usageCount: {
			userId: viewerId,
			usageDayJst: "2026-12-24",
			countedOperationCount: 1,
			dailyLimit: 10,
		},
	});
	const sourceReader: ManualSourceReader = {
		readManualSource: vi.fn().mockResolvedValue({
			messages: [{ speaker: "user", messageText: "Hello", spokenAt: now }],
			occurrences: [
				{
					recordingId: "recording-1" as never,
					startOffsetSeconds: 0,
					endOffsetSeconds: 20,
				},
			],
		}),
	};
	const stepWriter: ManualStepWriter = {
		writeManualStepDraft: vi.fn().mockResolvedValue({
			prerequisites: ["Prepare"],
			completionCriteria: "Done",
			steps: [
				{
					instruction: "Do it",
					sceneRecordingId: "recording-1" as never,
					sceneRecordingOffsetSeconds: 10,
				},
			],
		}),
	};
	const base = {
		viewerResolver,
		manualLookup,
		userDirectory: emptyUserDirectory,
		featureFlags: new Set<string>(),
		manualRepository,
		manualDocumentStore,
		manualVideoStore,
		manualVideoReader,
		sourceReader,
		stepWriter,
		manualSummaryRepository,
		manualRecordingIndex,
		manualVoiceOwnerReader,
		manualGenerationFailureRepository,
		manualGenerate: vi.fn(),
		runInBackground: vi.fn(),
		recordingFrameReader: {
			listRecordingFrameOffsets: vi.fn().mockResolvedValue([]),
			readRecordingFrame: vi.fn().mockResolvedValue(null),
		},
		consumeDailyOperation,
		manualIdGenerator: { generateManualId: vi.fn().mockReturnValue(manualId) },
		manualClock: { now: vi.fn().mockReturnValue(now) },
	};
	const dependencies = {
		...base,
		...overrides,
	} satisfies ManualEndpointDependencies;
	return {
		dependencies,
		viewerResolver,
		manualRepository,
		manualLookup,
		manualDocumentStore,
		manualVideoStore,
		manualVideoReader,
		sourceReader,
		stepWriter,
		manualSummaryRepository,
		manualRecordingIndex,
		consumeDailyOperation,
		manualVoiceOwnerReader,
		manualGenerationFailureRepository,
	};
};

const request = (
	path: string,
	method = "GET",
	body?: BodyInit,
	contentType?: string,
) =>
	new Request(`https://example.test${path}`, {
		method,
		body,
		headers: contentType ? { "content-type": contentType } : undefined,
	});

describe("handleManualRequest", () => {
	it.each([
		["invalid JSON", "not json"],
		["non-boolean value", JSON.stringify({ voiceReuseAllowed: "yes" })],
	] as const)("rejects %s voice permission body", async (_label, body) => {
		const fakes = makeDependencies();
		const response = await handleManualRequest(
			request(
				`/api/manuals/${manualId}/voice-reuse`,
				"PUT",
				body,
				"application/json",
			),
			fakes.dependencies,
		);
		expect(response?.status).toBe(400);
		expect(await response?.json()).toEqual({ error: "invalidBody" });
	});

	it("allows only the recording owner to persist voice permission", async () => {
		const fakes = makeDependencies();
		const manualVoiceOwnerReader = {
			findVoiceOwnerUserId: vi.fn().mockResolvedValue(viewerId),
		};
		const response = await handleManualRequest(
			request(
				`/api/manuals/${manualId}/voice-reuse`,
				"PUT",
				JSON.stringify({ voiceReuseAllowed: true }),
				"application/json",
			),
			{
				...fakes.dependencies,
				manualVoiceOwnerReader,
			},
		);
		expect(response?.status).toBe(200);
		expect(await response?.json()).toEqual({ voiceReuseAllowed: true });
	});

	it.each([
		["same-tenant non-owner", "user-2" as UserId, 403, "notAllowed"],
		["no voice owner", null, 403, "notAllowed"],
	] as const)(
		"rejects voice permission changes for %s without updating the manual",
		async (_label, ownerId, status, error) => {
			const fakes = makeDependencies();
			fakes.manualVoiceOwnerReader.findVoiceOwnerUserId.mockResolvedValue(
				ownerId,
			);
			const response = await handleManualRequest(
				request(
					`/api/manuals/${manualId}/voice-reuse`,
					"PUT",
					JSON.stringify({ voiceReuseAllowed: true }),
					"application/json",
				),
				fakes.dependencies,
			);
			expect(response?.status).toBe(status);
			expect(await response?.json()).toEqual({ error });
			expect(
				fakes.manualRepository.updateVoiceReuseAllowed,
			).not.toHaveBeenCalled();
			expect(fakes.consumeDailyOperation).not.toHaveBeenCalled();
		},
	);

	it("rejects an unknown manual, unauthenticated viewer, and does not count the operation", async () => {
		const unknown = makeDependencies();
		unknown.manualLookup.findManualById.mockResolvedValue(null);
		const unknownResponse = await handleManualRequest(
			request(
				`/api/manuals/${manualId}/voice-reuse`,
				"PUT",
				JSON.stringify({ voiceReuseAllowed: true }),
				"application/json",
			),
			unknown.dependencies,
		);
		expect(unknownResponse?.status).toBe(404);
		expect(
			unknown.manualRepository.updateVoiceReuseAllowed,
		).not.toHaveBeenCalled();

		const unauthenticated = makeDependencies(null);
		const unauthenticatedResponse = await handleManualRequest(
			request(
				`/api/manuals/${manualId}/voice-reuse`,
				"PUT",
				JSON.stringify({ voiceReuseAllowed: true }),
				"application/json",
			),
			unauthenticated.dependencies,
		);
		expect(unauthenticatedResponse?.status).toBe(401);
		expect(
			unauthenticated.manualRepository.updateVoiceReuseAllowed,
		).not.toHaveBeenCalled();
	});

	it("updates the permission value without consuming a daily operation", async () => {
		const fakes = makeDependencies();
		const response = await handleManualRequest(
			request(
				`/api/manuals/${manualId}/voice-reuse`,
				"PUT",
				JSON.stringify({ voiceReuseAllowed: true }),
				"application/json",
			),
			fakes.dependencies,
		);
		expect(response?.status).toBe(200);
		expect(fakes.manualRepository.updateVoiceReuseAllowed).toHaveBeenCalledWith(
			{
				manualId,
				voiceReuseAllowed: true,
			},
		);
		expect(fakes.consumeDailyOperation).not.toHaveBeenCalled();
	});

	it("does not return or save a voice video when permission is absent", async () => {
		const fakes = makeDependencies();
		fakes.manualVideoReader.readManualVideo.mockResolvedValue(null);
		const response = await handleManualRequest(
			request(`/api/manuals/${manualId}/versions/2/video`),
			fakes.dependencies,
		);
		expect(response?.status).toBe(404);
	});

	it("falls through for unknown paths and rejects unknown methods on known paths", async () => {
		const fakes = makeDependencies();
		expect(
			await handleManualRequest(request("/api/unknown"), fakes.dependencies),
		).toBeNull();
		const response = await handleManualRequest(
			request("/api/manuals", "PATCH"),
			fakes.dependencies,
		);
		expect(response?.status).toBe(405);
	});

	it.each([
		["unauthenticated", null, 401, { error: "unauthenticated" }],
		[
			"inactive viewer",
			{ ...viewer, accountStatus: "stopped" },
			403,
			{ error: "viewerNotActive" },
		],
	] as const)(
		"applies the %s guard to a known route",
		async (_name, resolvedViewer, status, body) => {
			const fakes = makeDependencies(resolvedViewer);
			const response = await handleManualRequest(
				request("/api/manuals"),
				fakes.dependencies,
			);
			expect(response?.status).toBe(status);
			expect(await response?.json()).toEqual(body);
			expect(
				fakes.manualSummaryRepository.listManualSummariesByTenantId,
			).not.toHaveBeenCalled();
		},
	);

	it("rejects regeneration when the existing manual belongs to another tenant", async () => {
		const fakes = makeDependencies();
		fakes.manualLookup.findWorkTenantId.mockResolvedValue(tenantId);
		fakes.manualRepository.findManualByWorkId.mockResolvedValue(manual);
		fakes.manualLookup.findManualTenantId.mockResolvedValue(
			"tenant-2" as TenantId,
		);
		const manualGenerate = vi.fn().mockResolvedValue({
			status: "ok",
			manualId,
			manualVersionNumber: 3,
		});

		const response = await handleManualRequest(
			request("/api/works/work-1/manual", "POST"),
			{ ...fakes.dependencies, manualGenerate },
		);

		expect(response?.status).toBe(403);
		expect(await response?.json()).toEqual({ error: "notAllowed" });
		expect(manualGenerate).not.toHaveBeenCalled();
		expect(fakes.sourceReader.readManualSource).not.toHaveBeenCalled();
		expect(fakes.stepWriter.writeManualStepDraft).not.toHaveBeenCalled();
		expect(fakes.manualRepository.saveManual).not.toHaveBeenCalled();
		expect(fakes.manualRepository.saveManualVersion).not.toHaveBeenCalled();
		expect(fakes.consumeDailyOperation).not.toHaveBeenCalled();
	});

	it.each([
		["unknown work", null, 404, { error: "notFound" }],
		["another tenant work", "tenant-2", 403, { error: "notAllowed" }],
	] as const)(
		"rejects manual generation for %s before invoking the generator",
		async (_name, workTenantId, status, body) => {
			const fakes = makeDependencies();
			fakes.manualLookup.findWorkTenantId.mockResolvedValue(workTenantId);
			const manualGenerate = vi.fn();
			const response = await handleManualRequest(
				request("/api/works/work-1/manual", "POST"),
				{ ...fakes.dependencies, manualGenerate },
			);
			expect(response?.status).toBe(status);
			expect(await response?.json()).toEqual(body);
			expect(fakes.manualLookup.findWorkTenantId).toHaveBeenCalledWith({
				workId: "work-1",
			});
			expect(manualGenerate).not.toHaveBeenCalled();
		},
	);

	it("lists summaries for the viewer tenant without changing the array", async () => {
		const fakes = makeDependencies();
		const summaries = [
			{ manualId: "manual-1", workId: "work-1", workName: "First work" },
			{ manualId: "manual-2", workId: "work-2", workName: "Second work" },
		];
		fakes.manualSummaryRepository.listManualSummariesByTenantId.mockResolvedValueOnce(
			summaries,
		);
		const response = await handleManualRequest(
			request("/api/manuals"),
			fakes.dependencies,
		);

		expect(response?.status).toBe(200);
		expect(await response?.json()).toEqual(summaries);
		expect(
			fakes.manualSummaryRepository.listManualSummariesByTenantId,
		).toHaveBeenCalledWith({ tenantId });
	});

	it("returns every manual version in ascending order and only the latest document", async () => {
		const fakes = makeDependencies();
		const response = await handleManualRequest(
			request(`/api/manuals/${manualId}`),
			fakes.dependencies,
		);
		const body = await response?.json();

		expect(response?.status).toBe(200);
		expect(body).toEqual({
			manualId,
			workId: "work-1",
			voiceReuseAllowed: false,
			canChangeVoiceReuse: true,
			sourceRecordingIds: ["recording-1"],
			videoEditInstructions: [],
			versions: [
				{
					manualVersionNumber: 1,
					createdAt: versions[1].createdAt,
					artifactKinds: ["document"],
					feedbacks: [],
				},
				{
					manualVersionNumber: 2,
					createdAt: versions[0].createdAt,
					artifactKinds: ["video"],
					feedbacks: [],
				},
			],
			document,
		});
		expect(
			fakes.manualGenerationFailureRepository
				.findLatestManualGenerationFailureOccurredAt,
		).not.toHaveBeenCalled();
		expect(body).not.toHaveProperty("generationFailures");
		expect(body).not.toHaveProperty("objectKey");
		expect(JSON.stringify(body)).not.toMatch(/\/api\/recordings\//);
		expect(fakes.manualDocumentStore.findManualDocument).toHaveBeenCalledWith({
			manualId,
			manualVersionNumber: 2,
		});
	});

	it.each([
		["owner allowed", viewerId, true, true],
		["non-owner denied", "user-2" as UserId, true, false],
	] as const)(
		"returns voice permission and capability for %s",
		async (_label, ownerId, voiceReuseAllowed, canChangeVoiceReuse) => {
			const fakes = makeDependencies();
			fakes.manualVoiceOwnerReader.findVoiceOwnerUserId.mockResolvedValue(
				ownerId,
			);
			fakes.manualLookup.findManualById.mockResolvedValue({
				...manual,
				voiceReuseAllowed,
			});
			const response = await handleManualRequest(
				request(`/api/manuals/${manualId}`),
				fakes.dependencies,
			);
			const body = await response?.json();
			expect(body.voiceReuseAllowed).toBe(voiceReuseAllowed);
			expect(body.canChangeVoiceReuse).toBe(canChangeVoiceReuse);
		},
	);

	it.each([
		[
			"selected frame",
			new Uint8Array([9]),
			"/api/manuals/manual-1/versions/2/steps/1/image",
		],
		["no frame", null, null],
	] as const)(
		"sets sceneImageUrl to %s",
		async (_label, frame, expectedUrl) => {
			const fakes = makeDependencies();
			fakes.manualDocumentStore.findManualDocument.mockResolvedValue({
				...document,
				steps: [
					{
						stepNumber: 1,
						instruction: "Do it",
						sceneRecordingId: "recording-1" as never,
						sceneRecordingOffsetSeconds: 10,
						sceneImageUrl: null,
					},
				],
			});
			const response = await handleManualRequest(
				request(`/api/manuals/${manualId}`),
				{
					...fakes.dependencies,
					recordingFrameReader: {
						listRecordingFrameOffsets: vi
							.fn()
							.mockResolvedValue(frame === null ? [] : [10]),
						readRecordingFrame: vi.fn().mockResolvedValue(frame),
					},
				},
			);
			const body = await response?.json();
			expect(body.document.steps[0].sceneImageUrl).toBe(expectedUrl);
		},
	);

	it("returns text and a null image URL for an image-less step", async () => {
		const fakes = makeDependencies();
		fakes.manualDocumentStore.findManualDocument.mockResolvedValue({
			...document,
			steps: [
				{
					stepNumber: 1,
					heading: "Save the file",
					instruction: "Click save",
					sceneRecordingId: null,
					sceneRecordingOffsetSeconds: null,
				} as never,
			],
		});

		const response = await handleManualRequest(
			request(`/api/manuals/${manualId}`),
			fakes.dependencies,
		);
		const body = await response?.json();

		expect(body.document.steps[0]).toMatchObject({
			heading: "Save the file",
			instruction: "Click save",
			sceneImageUrl: null,
		});
	});

	it("does not select a frame hidden by an earlier version or outside the work recordings", async () => {
		const fakes = makeDependencies();
		(
			fakes.dependencies.manualRecordingIndex
				.listRecordingIdsByWorkId as ReturnType<typeof vi.fn>
		).mockResolvedValue(["recording-1", "recording-2"]);
		fakes.manualRepository.listVideoEditInstructionsByVersion.mockResolvedValue(
			[
				{
					manualId,
					manualVersionNumber: 1,
					editAction: "cut",
					startOffsetSeconds: 0,
					endOffsetSeconds: 10,
					appliedAt: null,
				},
			],
		);
		fakes.manualDocumentStore.findManualDocument.mockResolvedValue({
			...document,
			steps: [
				{
					stepNumber: 1,
					instruction: "Earlier recording",
					sceneRecordingId: "recording-1" as never,
					sceneRecordingOffsetSeconds: 10,
					sceneImageUrl: null,
				},
				{
					stepNumber: 2,
					instruction: "Second work recording",
					sceneRecordingId: "recording-2" as never,
					sceneRecordingOffsetSeconds: 10,
					sceneImageUrl: null,
				},
				{
					stepNumber: 3,
					instruction: "Recording outside the work",
					sceneRecordingId: "recording-3" as never,
					sceneRecordingOffsetSeconds: 10,
					sceneImageUrl: null,
				},
			],
		});
		const response = await handleManualRequest(
			request(`/api/manuals/${manualId}`),
			{
				...fakes.dependencies,
				recordingFrameReader: {
					listRecordingFrameOffsets: vi.fn().mockResolvedValue([10]),
					readRecordingFrame: vi.fn().mockResolvedValue(new Uint8Array([9])),
				},
			},
		);
		const body = await response?.json();
		expect(body.document.steps[0].sceneImageUrl).toBeNull();
		expect(body.document.steps[1].sceneImageUrl).toBe(
			"/api/manuals/manual-1/versions/2/steps/2/image",
		);
		expect(body.document.steps[2].sceneImageUrl).toBeNull();
	});

	it("serves only the selected step frame and rejects missing or inaccessible frames", async () => {
		const fakes = makeDependencies();
		(
			fakes.dependencies.manualRecordingIndex
				.listRecordingIdsByWorkId as ReturnType<typeof vi.fn>
		).mockResolvedValue(["recording-1", "recording-2"]);
		const frameReader = {
			listRecordingFrameOffsets: vi.fn().mockResolvedValue([10]),
			readRecordingFrame: vi.fn().mockResolvedValue(new Uint8Array([1, 2, 3])),
		};
		fakes.manualDocumentStore.findManualDocument.mockResolvedValue({
			...document,
			steps: [
				{
					stepNumber: 1,
					instruction: "Do it",
					sceneRecordingId: "recording-1" as never,
					sceneRecordingOffsetSeconds: 10,
					sceneImageUrl: null,
				},
				{
					stepNumber: 2,
					instruction: "Do it again",
					sceneRecordingId: "recording-2" as never,
					sceneRecordingOffsetSeconds: 10,
					sceneImageUrl: null,
				},
				{
					stepNumber: 3,
					instruction: "Not part of this work",
					sceneRecordingId: "recording-3" as never,
					sceneRecordingOffsetSeconds: 10,
					sceneImageUrl: null,
				},
			],
		});
		const withReader = {
			...fakes.dependencies,
			recordingFrameReader: frameReader,
		};
		const response = await handleManualRequest(
			request(`/api/manuals/${manualId}/versions/2/steps/1/image`),
			withReader,
		);
		expect(response?.status).toBe(200);
		expect(response?.headers.get("content-type")).toBe("image/jpeg");
		if (response === null) throw new Error("Expected a step image response");
		expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([
			1, 2, 3,
		]);
		const secondRecordingResponse = await handleManualRequest(
			request(`/api/manuals/${manualId}/versions/2/steps/2/image`),
			withReader,
		);
		expect(secondRecordingResponse?.status).toBe(200);
		const outsideWorkResponse = await handleManualRequest(
			request(`/api/manuals/${manualId}/versions/2/steps/3/image`),
			withReader,
		);
		expect(outsideWorkResponse?.status).toBe(404);
		frameReader.listRecordingFrameOffsets.mockResolvedValue([]);
		const missing = await handleManualRequest(
			request(`/api/manuals/${manualId}/versions/2/steps/1/image`),
			withReader,
		);
		expect(missing?.status).toBe(404);
		fakes.manualLookup.findManualTenantId.mockResolvedValue(
			"tenant-2" as TenantId,
		);
		const forbidden = await handleManualRequest(
			request(`/api/manuals/${manualId}/versions/2/steps/1/image`),
			withReader,
		);
		expect(forbidden?.status).toBe(403);
	});

	it.each([
		[
			"with video",
			["video"] as ("video" | "document")[],
			new Uint8Array([4, 5]),
			200,
		],
		[
			"without video",
			["document"] as ("video" | "document")[],
			new Uint8Array([4, 5]),
			404,
		],
		[
			"without an edited file",
			["video"] as ("video" | "document")[],
			null,
			404,
		],
	] as const)(
		"handles video %s",
		async (_name, artifactKinds, bytes, status) => {
			const fakes = makeDependencies();
			(
				fakes.manualRepository.listManualVersionsByManualId as ReturnType<
					typeof vi.fn
				>
			).mockResolvedValue([{ ...versions[0], artifactKinds }]);
			fakes.manualVideoReader.readManualVideo.mockResolvedValue(bytes);
			const response = await handleManualRequest(
				request(`/api/manuals/${manualId}/versions/2/video`),
				fakes.dependencies,
			);

			expect(response?.status).toBe(status);
			if (status === 200) {
				if (!response || bytes === null || bytes === undefined)
					throw new Error("video response or expected bytes are missing");
				expect(response.headers.get("content-type")).toBe("video/webm");
				expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([
					...bytes,
				]);
			}
			expect(fakes.manualVideoReader.readManualVideo).toHaveBeenCalledWith({
				manualId,
				manualVersionNumber: 2,
				voiceAllowed: false,
			});
			expect(fakes.dependencies).not.toHaveProperty("recordingStorage");
		},
	);

	it("creates feedback and maps empty or invalid bodies", async () => {
		const success = makeDependencies();
		const successResponse = await handleManualRequest(
			request(
				`/api/manuals/${manualId}/versions/2/feedbacks`,
				"POST",
				JSON.stringify({ feedbackText: "fictional feedback" }),
				"application/json",
			),
			success.dependencies,
		);
		expect(successResponse?.status).toBe(201);
		expect(await successResponse?.json()).toMatchObject({
			feedbackText: "fictional feedback",
		});
		expect(success.manualRepository.saveManualFeedback).toHaveBeenCalledWith(
			expect.objectContaining({ feedbackText: "fictional feedback" }),
		);

		for (const [body, expected] of [
			[JSON.stringify({ feedbackText: "" }), { error: "emptyFeedback" }],
			["not json", { error: "invalidBody" }],
		] as const) {
			const fakes = makeDependencies();
			const response = await handleManualRequest(
				request(`/api/manuals/${manualId}/versions/2/feedbacks`, "POST", body),
				fakes.dependencies,
			);
			expect(response?.status).toBe(400);
			expect(await response?.json()).toEqual(expected);
			expect(fakes.manualRepository.saveManualFeedback).not.toHaveBeenCalled();
		}
	});

	it("creates edits and rejects invalid edits", async () => {
		const success = makeDependencies();
		const successResponse = await handleManualRequest(
			request(
				`/api/manuals/${manualId}/versions/2/video-edits`,
				"POST",
				JSON.stringify({
					editAction: "cut",
					startOffsetSeconds: 1,
					endOffsetSeconds: 2,
				}),
				"application/json",
			),
			success.dependencies,
		);
		expect(successResponse?.status).toBe(201);
		expect(await successResponse?.json()).toEqual({ status: "ok" });
		expect(
			success.manualRepository.saveVideoEditInstruction,
		).toHaveBeenCalledTimes(1);
		expect(success.consumeDailyOperation).toHaveBeenCalledWith(
			expect.objectContaining({ operation: "requestVideoEdit" }),
		);

		const limit = makeDependencies();
		limit.consumeDailyOperation.mockResolvedValueOnce({
			status: "limitReached",
			usageCount: {},
		});
		const limitResponse = await handleManualRequest(
			request(
				`/api/manuals/${manualId}/versions/2/video-edits`,
				"POST",
				JSON.stringify({
					editAction: "cut",
					startOffsetSeconds: 1,
					endOffsetSeconds: 2,
				}),
				"application/json",
			),
			limit.dependencies,
		);
		expect(limitResponse?.status).toBe(429);
		expect(await limitResponse?.json()).toEqual({ error: "dailyLimitReached" });
		expect(
			limit.manualRepository.saveVideoEditInstruction,
		).not.toHaveBeenCalled();

		for (const [payload, expected] of [
			[
				{ editAction: "fade", startOffsetSeconds: 1, endOffsetSeconds: 2 },
				{ error: "unknownEditAction" },
			],
			[
				{ editAction: "cut", startOffsetSeconds: 2, endOffsetSeconds: 2 },
				{ error: "invalidRange" },
			],
		] as const) {
			const fakes = makeDependencies();
			const response = await handleManualRequest(
				request(
					`/api/manuals/${manualId}/versions/2/video-edits`,
					"POST",
					JSON.stringify(payload),
					"application/json",
				),
				fakes.dependencies,
			);
			expect(response?.status).toBe(400);
			expect(await response?.json()).toEqual(expected);
		}
	});

	it("saves only valid WebM bytes as the next edited version", async () => {
		const fakes = makeDependencies();
		const bytes = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 9]);
		const response = await handleManualRequest(
			request(
				`/api/manuals/${manualId}/versions/2/edited-video?voiceIncluded=false`,
				"POST",
				bytes,
				"video/webm",
			),
			fakes.dependencies,
		);
		expect(response?.status).toBe(201);
		expect(await response?.json()).toEqual({ manualVersionNumber: 3 });
		expect(fakes.manualVideoStore.saveManualVideo).toHaveBeenCalledWith({
			manualId,
			manualVersionNumber: 3,
			bytes,
			voiceIncluded: false,
		});

		for (const [body, expected] of [
			[new Uint8Array(), { error: "emptyVideo" }],
			[new Uint8Array([0, 1, 2, 3]), { error: "notWebm" }],
		] as const) {
			const invalid = makeDependencies();
			const invalidResponse = await handleManualRequest(
				request(
					`/api/manuals/${manualId}/versions/2/edited-video?voiceIncluded=false`,
					"POST",
					body,
					"video/webm",
				),
				invalid.dependencies,
			);
			expect(invalidResponse?.status).toBe(400);
			expect(await invalidResponse?.json()).toEqual(expected);
		}
	});

	it.each(["true", undefined] as const)(
		"rejects voice-including edited video when permission is false (%s)",
		async (voiceIncluded) => {
			const fakes = makeDependencies();
			const url = new URL(
				`https://example.test/api/manuals/${manualId}/versions/2/edited-video`,
			);
			if (voiceIncluded !== undefined)
				url.searchParams.set("voiceIncluded", voiceIncluded);
			const response = await handleManualRequest(
				new Request(url, {
					method: "POST",
					body: Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3]),
					headers: { "content-type": "video/webm" },
				}),
				fakes.dependencies,
			);
			expect(response?.status).toBe(403);
			expect(await response?.json()).toEqual({ error: "voiceNotAllowed" });
			expect(fakes.manualVideoStore.saveManualVideo).not.toHaveBeenCalled();
		},
	);

	it("checks cross-tenant access before voice permission for edited videos", async () => {
		const fakes = makeDependencies();
		fakes.manualLookup.findManualTenantId.mockResolvedValue(
			"tenant-2" as TenantId,
		);
		const response = await handleManualRequest(
			new Request(
				`https://example.test/api/manuals/${manualId}/versions/2/edited-video`,
				{
					method: "POST",
					body: Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3]),
					headers: { "content-type": "video/webm" },
				},
			),
			fakes.dependencies,
		);
		expect(response?.status).toBe(403);
		expect(await response?.json()).toEqual({ error: "notAllowed" });
		expect(fakes.manualVideoStore.saveManualVideo).not.toHaveBeenCalled();
	});

	it("saves a silent edited video and passes voice permission to video reads", async () => {
		const fakes = makeDependencies();
		const response = await handleManualRequest(
			new Request(
				`https://example.test/api/manuals/${manualId}/versions/2/edited-video?voiceIncluded=false`,
				{
					method: "POST",
					body: Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3]),
					headers: { "content-type": "video/webm" },
				},
			),
			fakes.dependencies,
		);
		expect(response?.status).toBe(201);
		expect(fakes.manualVideoStore.saveManualVideo).toHaveBeenCalledWith({
			manualId,
			manualVersionNumber: 3,
			bytes: expect.any(Uint8Array),
			voiceIncluded: false,
		});
		await handleManualRequest(
			request(`/api/manuals/${manualId}/versions/2/video`),
			fakes.dependencies,
		);
		expect(fakes.manualVideoReader.readManualVideo).toHaveBeenCalledWith({
			manualId,
			manualVersionNumber: 2,
			voiceAllowed: false,
		});
	});

	it.each([
		[
			"success",
			{ status: "ok", manualId, manualVersionNumber: 1 },
			201,
			{ manualId, manualVersionNumber: 1 },
		],
		[
			"daily limit",
			{ status: "error", reason: "dailyLimitReached" },
			429,
			{ error: "dailyLimitReached" },
		],
		[
			"no source messages",
			{ status: "error", reason: "noSourceMessages" },
			422,
			{ error: "noSourceMessages" },
		],
		[
			"no occurrences",
			{ status: "error", reason: "noOccurrences" },
			422,
			{ error: "noOccurrences" },
		],
		[
			"other error",
			{ status: "error", reason: "stepOutsideOccurrence" },
			422,
			{ error: "stepOutsideOccurrence" },
		],
	] as const)(
		"maps manual generation %s",
		async (_name, result, status, body) => {
			const fakes = makeDependencies();
			const response = await handleManualRequest(
				request("/api/works/work-1/manual", "POST"),
				{
					...fakes.dependencies,
					manualGenerate: vi.fn().mockResolvedValue(result),
				},
			);
			expect(response?.status).toBe(status);
			expect(await response?.json()).toEqual(body);
		},
	);
});

const startGate = (requiredStarts: readonly string[]) => {
	const started = new Set<string>();
	let open: () => void = () => undefined;
	const opened = new Promise<void>((resolve) => {
		open = resolve;
	});
	return async (start: string) => {
		started.add(start);
		if (requiredStarts.every((required) => started.has(required))) open();
		await opened;
	};
};

describe("manual detail reads", () => {
	it("starts the reads that need only the manual id after the access check, before any of them resolves", async () => {
		const fakes = makeDependencies();
		const arrive = startGate([
			"findManualById",
			"listManualVersionsByManualId",
			"findVoiceOwnerUserId",
		]);
		fakes.manualLookup.findManualById
			.mockResolvedValueOnce(manual)
			.mockImplementation(async () => {
				await arrive("findManualById");
				return manual;
			});
		fakes.manualLookup.findManualTenantId.mockImplementation(async () => {
			return tenantId;
		});
		(
			fakes.manualRepository.listManualVersionsByManualId as ReturnType<
				typeof vi.fn
			>
		).mockImplementation(async () => {
			await arrive("listManualVersionsByManualId");
			return versions;
		});
		fakes.manualVoiceOwnerReader.findVoiceOwnerUserId.mockImplementation(
			async () => {
				await arrive("findVoiceOwnerUserId");
				return viewerId;
			},
		);
		const response = await handleManualRequest(
			request(`/api/manuals/${manualId}`),
			fakes.dependencies,
		);
		expect(response?.status).toBe(200);
		expect(await response?.json()).toMatchObject({
			manualId,
			workId: "work-1",
		});
	});

	it("returns the latest saved feedback regeneration failure", async () => {
		const fakes = makeDependencies(viewer, {
			featureFlags: new Set(["manual-regeneration-failure"]),
		});
		fakes.manualGenerationFailureRepository.findLatestManualGenerationFailureOccurredAt.mockResolvedValue(
			"2026-12-24T00:00:04.000Z",
		);
		fakes.manualRepository.listManualFeedbacksByVersion.mockResolvedValue([
			{
				manualId,
				manualVersionNumber: 2,
				authorUserId: viewerId,
				submittedAt: "2026-12-24T00:00:05.000Z",
				feedbackText: "Newer feedback",
			},
		]);
		const response = await handleManualRequest(
			request(`/api/manuals/${manualId}`),
			fakes.dependencies,
		);

		expect(await response?.json()).toMatchObject({
			regenerationFailedAt: "2026-12-24T00:00:04.000Z",
		});
	});

	it("omits the regeneration failure and skips its lookup when the flag is off", async () => {
		const fakes = makeDependencies();
		const response = await handleManualRequest(
			request(`/api/manuals/${manualId}`),
			fakes.dependencies,
		);

		expect(response?.status).toBe(200);
		expect(await response?.json()).not.toHaveProperty("regenerationFailedAt");
		expect(
			fakes.manualGenerationFailureRepository
				.findLatestManualGenerationFailureOccurredAt,
		).not.toHaveBeenCalled();
	});

	it("starts the reads that need the manual or its versions concurrently", async () => {
		const fakes = makeDependencies();
		const arrive = startGate([
			"feedbacks-1",
			"feedbacks-2",
			"findManualDocument",
			"listRecordingIdsByWorkId",
			"listVideoEditInstructionsByVersion",
		]);
		(
			fakes.manualRepository.listManualFeedbacksByVersion as ReturnType<
				typeof vi.fn
			>
		).mockImplementation(async (input: { manualVersionNumber: number }) => {
			await arrive(`feedbacks-${input.manualVersionNumber}`);
			return [];
		});
		fakes.manualDocumentStore.findManualDocument.mockImplementation(
			async () => {
				await arrive("findManualDocument");
				return document;
			},
		);
		fakes.manualRecordingIndex.listRecordingIdsByWorkId.mockImplementation(
			async () => {
				await arrive("listRecordingIdsByWorkId");
				return ["recording-1"];
			},
		);
		fakes.manualRepository.listVideoEditInstructionsByVersion.mockImplementation(
			async () => {
				await arrive("listVideoEditInstructionsByVersion");
				return [];
			},
		);
		const response = await handleManualRequest(
			request(`/api/manuals/${manualId}`),
			fakes.dependencies,
		);
		expect(response?.status).toBe(200);
		expect(await response?.json()).toMatchObject({
			manualId,
			workId: "work-1",
		});
	});

	it("returns only the access error to a viewer outside the manual's tenant, even when the content reads resolve", async () => {
		const fakes = makeDependencies();
		fakes.manualLookup.findManualTenantId.mockResolvedValue(
			"tenant-2" as TenantId,
		);
		const response = await handleManualRequest(
			request(`/api/manuals/${manualId}`),
			fakes.dependencies,
		);
		expect(response?.status).toBe(403);
		expect(await response?.json()).toEqual({ error: "notAllowed" });
	});

	it("returns only the not-found error for an unknown manual, even when the content reads resolve", async () => {
		const fakes = makeDependencies();
		fakes.manualLookup.findManualById.mockResolvedValue(null);
		const response = await handleManualRequest(
			request(`/api/manuals/${manualId}`),
			fakes.dependencies,
		);
		expect(response?.status).toBe(404);
		expect(await response?.json()).toEqual({ error: "notFound" });
	});
});

describe("manual visibility with the user-edit flag", () => {
	const organizationOne = "organization-1" as OrganizationId;
	const organizationTwo = "organization-2" as OrganizationId;
	const viewerInOrganizationOne: User = {
		...viewer,
		userOrganizations: [{ userId: viewerId, organizationId: organizationOne }],
	};
	const recorderIn = (
		userId: string,
		organizationId: OrganizationId,
	): User => ({
		...viewer,
		userId: userId as UserId,
		userOrganizations: [],
		userOrganizationPositions: [
			{
				userId: userId as UserId,
				organizationId,
				positionId: "position-1" as PositionId,
			},
		],
	});
	const recorders = [
		recorderIn("recorder-visible", organizationOne),
		recorderIn("recorder-hidden", organizationTwo),
	];
	const directory: UserDirectory = {
		findUserById: async (userId: UserId) =>
			recorders.find((recorder) => recorder.userId === userId) ?? null,
		listUsersByTenantId: async () => recorders,
		listPositionsByTenantId: async () => [],
		listRolesByTenantId: async () => [],
		listSuperUserRoles: async () => [],
	};
	const flagOnOverrides = {
		featureFlags: new Set([USER_EDIT_FEATURE_FLAG]),
		userDirectory: directory,
	};

	it("serves a manual to a same-tenant viewer who cannot see its source recording's organization", async () => {
		const fakes = makeDependencies(viewerInOrganizationOne, flagOnOverrides);
		const response = await handleManualRequest(
			request(`/api/manuals/${manualId}`),
			fakes.dependencies,
		);
		expect(response?.status).toBe(200);
	});

	it("lists every tenant manual with the flag on, regardless of recorder organizations", async () => {
		const fakes = makeDependencies(viewerInOrganizationOne, flagOnOverrides);
		const summaries = [
			{ manualId: "manual-visible", workId: "work-1", workName: "Visible" },
			{ manualId: "manual-hidden", workId: "work-2", workName: "Hidden" },
		];
		fakes.manualSummaryRepository.listManualSummariesByTenantId.mockResolvedValue(
			summaries,
		);
		const response = await handleManualRequest(
			request("/api/manuals"),
			fakes.dependencies,
		);
		expect(await response?.json()).toEqual(summaries);
	});

	it("lists every tenant manual without recorder checks when the flag is off", async () => {
		const fakes = makeDependencies(viewerInOrganizationOne, {
			userDirectory: directory,
		});
		const summaries = [
			{ manualId: "manual-visible", workId: "work-1", workName: "Visible" },
			{ manualId: "manual-hidden", workId: "work-2", workName: "Hidden" },
		];
		fakes.manualSummaryRepository.listManualSummariesByTenantId.mockResolvedValue(
			summaries,
		);
		const response = await handleManualRequest(
			request("/api/manuals"),
			fakes.dependencies,
		);
		expect(await response?.json()).toEqual(summaries);
	});
});
