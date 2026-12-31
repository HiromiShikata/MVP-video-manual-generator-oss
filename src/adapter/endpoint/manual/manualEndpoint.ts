import { selectStepFrameOffset } from "../../../domain/manual/selectStepFrameOffset";
import type { ManualId, RecordingId, UserId } from "../../../domain/shared/ids";
import type { UtcIso8601 } from "../../../domain/shared/UtcIso8601";
import type { User } from "../../../domain/user/User";
import { MANUAL_REGENERATION_FAILURE_FEATURE_FLAG } from "../../../featureFlags";
import { checkManualAccess } from "../../../usecase/manual/manualAccess";
import { manualEditedVideoSave } from "../../../usecase/manual/manualEditedVideoSave";
import { manualFeedbackCreate } from "../../../usecase/manual/manualFeedbackCreate";
import type { ManualGenerateResult } from "../../../usecase/manual/manualGenerate";
import type { ManualGenerationRunInput } from "../../../usecase/manual/manualGenerationRun";
import type {
	ConsumeDailyOperation,
	ManualClock,
	ManualCreationFailureListReader,
	ManualDocumentStore,
	ManualGenerationFailureLookup,
	ManualLookup,
	ManualRecordingIndex,
	ManualRepository,
	ManualSummaryRepository,
	ManualVideoReader,
	ManualVideoStore,
} from "../../../usecase/manual/manualPorts";
import { manualRegenerationFailureFind } from "../../../usecase/manual/manualRegenerationFailureFind";
import { videoEditInstructionCreate } from "../../../usecase/manual/videoEditInstructionCreate";

export type ManualGenerateRunner = (
	input: ManualGenerationRunInput,
) => Promise<ManualGenerateResult>;

export type ManualEndpointDependencies = {
	viewerResolver: (request: Request) => Promise<User | null>;
	manualRepository: ManualRepository &
		Required<
			Pick<
				ManualRepository,
				"deleteManualVersion" | "updateManualVersionArtifactKinds"
			>
		>;
	manualLookup: ManualLookup;
	featureFlags: ReadonlySet<string>;
	manualDocumentStore: ManualDocumentStore;
	manualVideoStore: ManualVideoStore;
	manualVideoReader: ManualVideoReader;
	manualSummaryRepository: ManualSummaryRepository;
	manualRecordingIndex: ManualRecordingIndex;
	consumeDailyOperation: ConsumeDailyOperation;
	manualGenerate: ManualGenerateRunner;
	manualGenerationFailureRepository: ManualGenerationFailureLookup &
		ManualCreationFailureListReader;
	runInBackground: (task: Promise<unknown>) => void;
	manualClock: ManualClock;
	manualVoiceOwnerReader: {
		findVoiceOwnerUserId(input: { manualId: ManualId }): Promise<UserId | null>;
	};
	recordingFrameReader: {
		listRecordingFrameOffsets(input: {
			recordingId: RecordingId;
		}): Promise<number[]>;
		readRecordingFrame(input: {
			recordingId: RecordingId;
			offsetSeconds: number;
		}): Promise<Uint8Array<ArrayBuffer> | null>;
	};
};

type RouteName =
	| "manualList"
	| "manualCreationFailureList"
	| "manualGet"
	| "manualVideoGet"
	| "manualFeedbackCreate"
	| "videoEditInstructionCreate"
	| "editedVideoSave"
	| "manualGenerate"
	| "voiceReuseUpdate"
	| "stepImageGet";

const routeMethods: Record<RouteName, "GET" | "POST" | "PUT"> = {
	manualList: "GET",
	manualCreationFailureList: "GET",
	manualGet: "GET",
	manualVideoGet: "GET",
	manualFeedbackCreate: "POST",
	videoEditInstructionCreate: "POST",
	editedVideoSave: "POST",
	manualGenerate: "POST",
	voiceReuseUpdate: "PUT",
	stepImageGet: "GET",
};

const routePatterns: [RouteName, RegExp][] = [
	["manualList", /^\/api\/manuals$/],
	["manualCreationFailureList", /^\/api\/manual-creation-failures$/],
	["manualGet", /^\/api\/manuals\/([^/]+)$/],
	["manualVideoGet", /^\/api\/manuals\/([^/]+)\/versions\/(\d+)\/video$/],
	[
		"manualFeedbackCreate",
		/^\/api\/manuals\/([^/]+)\/versions\/(\d+)\/feedbacks$/,
	],
	[
		"videoEditInstructionCreate",
		/^\/api\/manuals\/([^/]+)\/versions\/(\d+)\/video-edits$/,
	],
	[
		"editedVideoSave",
		/^\/api\/manuals\/([^/]+)\/versions\/(\d+)\/edited-video$/,
	],
	["manualGenerate", /^\/api\/works\/([^/]+)\/manual$/],
	["voiceReuseUpdate", /^\/api\/manuals\/([^/]+)\/voice-reuse$/],
	[
		"stepImageGet",
		/^\/api\/manuals\/([^/]+)\/versions\/(\d+)\/steps\/(\d+)\/image$/,
	],
];

const json = (body: unknown, status = 200): Response =>
	Response.json(body, { status });

const matchRoute = (
	pathname: string,
): { name: RouteName; parameters: string[] } | null => {
	for (const [name, pattern] of routePatterns) {
		const match = pathname.match(pattern);
		if (match !== null) return { name, parameters: match.slice(1) };
	}
	return null;
};

const readJsonObject = async (
	request: Request,
): Promise<Record<string, unknown> | null> => {
	try {
		const value: unknown = await request.json();
		return typeof value === "object" && value !== null && !Array.isArray(value)
			? (value as Record<string, unknown>)
			: null;
	} catch {
		return null;
	}
};

const accessFailureResponse = (
	status: "notFound" | "notAllowed" | "versionNotFound",
): Response =>
	status === "notAllowed"
		? json({ error: "notAllowed" }, 403)
		: json({ error: status }, 404);

const findStepFrameOffset = async (
	deps: ManualEndpointDependencies,
	manualId: ManualId,
	versions: { manualVersionNumber: number }[],
	step: {
		sceneRecordingId: RecordingId | null;
		sceneRecordingOffsetSeconds: number | null;
	},
	applyHiddenRanges: boolean,
): Promise<number | null> => {
	if (
		step.sceneRecordingId === null ||
		step.sceneRecordingOffsetSeconds === null
	)
		return null;
	const hiddenRanges = applyHiddenRanges
		? (
				await Promise.all(
					versions.map((version) =>
						deps.manualRepository.listVideoEditInstructionsByVersion({
							manualId,
							manualVersionNumber: version.manualVersionNumber,
						}),
					),
				)
			)
				.flat()
				.map((instruction) => ({
					startOffsetSeconds: instruction.startOffsetSeconds,
					endOffsetSeconds: instruction.endOffsetSeconds,
				}))
		: [];
	return selectStepFrameOffset({
		stepOffsetSeconds: step.sceneRecordingOffsetSeconds,
		frameOffsetsSeconds:
			await deps.recordingFrameReader.listRecordingFrameOffsets({
				recordingId: step.sceneRecordingId,
			}),
		hiddenRanges,
	});
};

const handleManualGet = async (
	deps: ManualEndpointDependencies,
	viewer: User,
	manualId: ManualId,
): Promise<Response> => {
	const access = await checkManualAccess(deps.manualLookup, viewer, manualId);
	if (access !== "ok") return accessFailureResponse(access);
	const [manual, unsortedVersions, voiceOwnerId] = await Promise.all([
		deps.manualLookup.findManualById({ manualId }),
		deps.manualRepository.listManualVersionsByManualId({ manualId }),
		deps.manualVoiceOwnerReader.findVoiceOwnerUserId({ manualId }),
	]);
	if (manual === null) return json({ error: "notFound" }, 404);
	const versions = [...unsortedVersions].sort(
		(first, second) => first.manualVersionNumber - second.manualVersionNumber,
	);
	const latest = versions[versions.length - 1];
	const [
		feedbacksByVersion,
		document,
		sourceRecordingIds,
		videoEditInstructions,
	] = await Promise.all([
		Promise.all(
			versions.map((version) =>
				deps.manualRepository.listManualFeedbacksByVersion({
					manualId,
					manualVersionNumber: version.manualVersionNumber,
				}),
			),
		),
		latest === undefined
			? null
			: deps.manualDocumentStore.findManualDocument({
					manualId,
					manualVersionNumber: latest.manualVersionNumber,
				}),
		deps.manualRecordingIndex.listRecordingIdsByWorkId({
			workId: manual.workId,
		}),
		latest === undefined
			? []
			: deps.manualRepository.listVideoEditInstructionsByVersion({
					manualId,
					manualVersionNumber: latest.manualVersionNumber,
				}),
	]);
	const documentWithImages =
		document === null
			? null
			: {
					...document,
					steps: await Promise.all(
						document.steps.map(async (step) => {
							if (
								step.sceneRecordingId === null ||
								step.sceneRecordingOffsetSeconds === null
							)
								return { ...step, sceneImageUrl: null };
							if (!sourceRecordingIds.includes(step.sceneRecordingId))
								return { ...step, sceneImageUrl: null };
							const offset = await findStepFrameOffset(
								deps,
								manualId,
								versions,
								step,
								sourceRecordingIds[0] === step.sceneRecordingId,
							);
							return {
								...step,
								sceneImageUrl:
									offset === null
										? null
										: `/api/manuals/${manualId}/versions/${document.manualVersionNumber}/steps/${step.stepNumber}/image`,
							};
						}),
					),
				};
	const voiceReuseAllowed = manual.voiceReuseAllowed;
	const regenerationFailureEnabled = deps.featureFlags.has(
		MANUAL_REGENERATION_FAILURE_FEATURE_FLAG,
	);
	const regenerationFailedAt = regenerationFailureEnabled
		? await manualRegenerationFailureFind({
				failureRepository: deps.manualGenerationFailureRepository,
			})({
				workId: manual.workId,
				versionCreatedAts: versions.map(
					(version) => version.createdAt,
				) as UtcIso8601[],
			})
		: null;
	return json({
		manualId,
		workId: manual.workId,
		voiceReuseAllowed,
		canChangeVoiceReuse: voiceOwnerId === viewer.userId,
		sourceRecordingIds,
		videoEditInstructions,
		versions: versions.map((version, index) => ({
			manualVersionNumber: version.manualVersionNumber,
			createdAt: version.createdAt,
			artifactKinds: version.artifactKinds,
			feedbacks: (feedbacksByVersion[index] ?? []).map((feedback) => ({
				feedbackText: feedback.feedbackText,
				submittedAt: feedback.submittedAt,
			})),
		})),
		document: documentWithImages,
		...(regenerationFailureEnabled ? { regenerationFailedAt } : {}),
	});
};

const handleManualVideoGet = async (
	deps: ManualEndpointDependencies,
	viewer: User,
	manualId: ManualId,
	manualVersionNumber: number,
): Promise<Response> => {
	const access = await checkManualAccess(deps.manualLookup, viewer, manualId);
	if (access !== "ok") return accessFailureResponse(access);
	const versions = await deps.manualRepository.listManualVersionsByManualId({
		manualId,
	});
	const manual = await deps.manualLookup.findManualById({ manualId });
	const bytes = await deps.manualVideoReader.readManualVideo({
		manualId,
		manualVersionNumber,
		voiceAllowed: manual?.voiceReuseAllowed === true,
	});
	const version = versions.find(
		(item) => item.manualVersionNumber === manualVersionNumber,
	);
	if (
		version === undefined ||
		!version.artifactKinds.includes("video") ||
		bytes === null
	)
		return json({ error: "versionNotFound" }, 404);
	return new Response(bytes, {
		status: 200,
		headers: { "content-type": "video/webm" },
	});
};

const handleVoiceReuseUpdate = async (
	deps: ManualEndpointDependencies,
	viewer: User,
	request: Request,
	manualId: ManualId,
): Promise<Response> => {
	const body = await readJsonObject(request);
	if (body === null || typeof body.voiceReuseAllowed !== "boolean")
		return json({ error: "invalidBody" }, 400);
	const access = await checkManualAccess(deps.manualLookup, viewer, manualId);
	if (access !== "ok") return accessFailureResponse(access);
	const ownerId = await deps.manualVoiceOwnerReader.findVoiceOwnerUserId({
		manualId,
	});
	if (ownerId === null || ownerId !== viewer.userId)
		return json({ error: "notAllowed" }, 403);
	await deps.manualRepository.updateVoiceReuseAllowed({
		manualId,
		voiceReuseAllowed: body.voiceReuseAllowed,
	});
	return json({ voiceReuseAllowed: body.voiceReuseAllowed });
};

const handleStepImageGet = async (
	deps: ManualEndpointDependencies,
	viewer: User,
	manualId: ManualId,
	manualVersionNumber: number,
	stepNumber: number,
): Promise<Response> => {
	const access = await checkManualAccess(deps.manualLookup, viewer, manualId);
	if (access !== "ok") return accessFailureResponse(access);
	const versions = await deps.manualRepository.listManualVersionsByManualId({
		manualId,
	});
	if (
		!versions.some(
			(version) => version.manualVersionNumber === manualVersionNumber,
		)
	)
		return json({ error: "versionNotFound" }, 404);
	const document = await deps.manualDocumentStore.findManualDocument({
		manualId,
		manualVersionNumber,
	});
	const step = document?.steps.find((item) => item.stepNumber === stepNumber);
	if (!step) return json({ error: "stepNotFound" }, 404);
	if (
		step.sceneRecordingId === null ||
		step.sceneRecordingOffsetSeconds === null
	)
		return json({ error: "stepNotFound" }, 404);
	const sourceRecordingIds =
		await deps.manualRecordingIndex.listRecordingIdsByWorkId({
			workId:
				(await deps.manualLookup.findManualById({ manualId }))?.workId ?? "",
		});
	if (!sourceRecordingIds.includes(step.sceneRecordingId))
		return json({ error: "stepNotFound" }, 404);
	const offset = await findStepFrameOffset(
		deps,
		manualId,
		versions,
		step,
		sourceRecordingIds[0] === step.sceneRecordingId,
	);
	if (offset === null) return json({ error: "stepNotFound" }, 404);
	const bytes = await deps.recordingFrameReader.readRecordingFrame({
		recordingId: step.sceneRecordingId,
		offsetSeconds: offset,
	});
	return bytes === null
		? json({ error: "stepNotFound" }, 404)
		: new Response(bytes, {
				status: 200,
				headers: { "content-type": "image/jpeg" },
			});
};

const handleManualFeedbackCreate = async (
	deps: ManualEndpointDependencies,
	viewer: User,
	request: Request,
	manualId: ManualId,
	manualVersionNumber: number,
): Promise<Response> => {
	const body = await readJsonObject(request);
	if (body === null || typeof body.feedbackText !== "string")
		return json({ error: "invalidBody" }, 400);
	const result = await manualFeedbackCreate(
		{
			manualLookup: deps.manualLookup,
			manualRepository: deps.manualRepository,
			consumeDailyOperation: deps.consumeDailyOperation,
		},
		{
			viewer,
			manualId,
			manualVersionNumber,
			feedbackText: body.feedbackText,
			submittedAt: deps.manualClock.now(),
		},
	);
	switch (result.status) {
		case "ok": {
			const manual = await deps.manualLookup.findManualById({ manualId });
			if (manual !== null)
				deps.runInBackground(
					deps.manualGenerate({
						workId: manual.workId,
						requestedByUserId: viewer.userId,
						trigger: "feedback",
						countRegeneration: false,
						feedbackManualVersionNumber: manualVersionNumber,
					}),
				);
			return json(result.feedback, 201);
		}
		case "emptyFeedbackText":
			return json({ error: "emptyFeedback" }, 400);
		case "dailyLimitReached":
			return json({ error: "dailyLimitReached" }, 429);
		case "notFound":
		case "notAllowed":
		case "versionNotFound":
			return accessFailureResponse(result.status);
	}
};

const handleVideoEditInstructionCreate = async (
	deps: ManualEndpointDependencies,
	viewer: User,
	request: Request,
	manualId: ManualId,
	manualVersionNumber: number,
): Promise<Response> => {
	const body = await readJsonObject(request);
	if (
		body === null ||
		typeof body.editAction !== "string" ||
		typeof body.startOffsetSeconds !== "number" ||
		typeof body.endOffsetSeconds !== "number"
	)
		return json({ error: "invalidBody" }, 400);
	try {
		const result = await videoEditInstructionCreate(
			{
				manualLookup: deps.manualLookup,
				manualRepository: deps.manualRepository,
				consumeDailyOperation: deps.consumeDailyOperation,
			},
			{
				viewer,
				manualId,
				manualVersionNumber,
				editAction: body.editAction,
				startOffsetSeconds: body.startOffsetSeconds,
				endOffsetSeconds: body.endOffsetSeconds,
				occurredAt: deps.manualClock.now(),
			},
		);
		switch (result.status) {
			case "ok":
				return json({ status: "ok" }, 201);
			case "error":
				return json(
					{ error: result.reason },
					result.reason === "dailyLimitReached" ? 429 : 400,
				);
			case "notFound":
			case "notAllowed":
			case "versionNotFound":
				return accessFailureResponse(result.status);
		}
	} catch (error) {
		console.error("video edit instruction could not be created", error);
		return json({ error: "internalError" }, 500);
	}
};

const handleEditedVideoSave = async (
	deps: ManualEndpointDependencies,
	viewer: User,
	request: Request,
	manualId: ManualId,
	sourceManualVersionNumber: number,
): Promise<Response> => {
	try {
		const access = await checkManualAccess(deps.manualLookup, viewer, manualId);
		if (access !== "ok") return accessFailureResponse(access);
		const manual = await deps.manualLookup.findManualById({ manualId });
		if (manual === null) return json({ error: "notFound" }, 404);
		const voiceIncluded =
			new URL(request.url).searchParams.get("voiceIncluded") !== "false";
		if (voiceIncluded && !manual.voiceReuseAllowed)
			return json({ error: "voiceNotAllowed" }, 403);
		const result = await manualEditedVideoSave(
			{
				manualLookup: deps.manualLookup,
				manualRepository: deps.manualRepository,
				manualDocumentStore: deps.manualDocumentStore,
				manualVideoStore: deps.manualVideoStore,
				manualClock: deps.manualClock,
			},
			{
				viewer,
				manualId,
				sourceManualVersionNumber,
				webmBytes: new Uint8Array(await request.arrayBuffer()),
				voiceIncluded,
			},
		);
		switch (result.status) {
			case "ok":
				return json({ manualVersionNumber: result.manualVersionNumber }, 201);
			case "error":
				return json({ error: result.reason }, 400);
			case "notFound":
			case "notAllowed":
			case "versionNotFound":
				return accessFailureResponse(result.status);
		}
	} catch (error) {
		console.error("edited manual video could not be saved", error);
		return json({ error: "internalError" }, 500);
	}
};

const handleManualGenerate = async (
	deps: ManualEndpointDependencies,
	viewer: User,
	workId: string,
): Promise<Response> => {
	const workTenantId =
		(await deps.manualLookup.findWorkTenantId?.({ workId })) ?? null;
	if (workTenantId === null) return accessFailureResponse("notFound");
	if (workTenantId !== viewer.tenantId)
		return accessFailureResponse("notAllowed");
	const existingManual = await deps.manualRepository.findManualByWorkId({
		workId,
	});
	if (existingManual !== null) {
		const manualTenantId = await deps.manualLookup.findManualTenantId({
			manualId: existingManual.manualId as ManualId,
		});
		if (manualTenantId === null) return accessFailureResponse("notFound");
		if (manualTenantId !== viewer.tenantId)
			return accessFailureResponse("notAllowed");
	}
	const result = await deps.manualGenerate({
		workId,
		requestedByUserId: viewer.userId,
		trigger: "manualCreate",
	});
	if (result.status === "ok")
		return json(
			{
				manualId: result.manualId,
				manualVersionNumber: result.manualVersionNumber,
			},
			201,
		);
	return json(
		{ error: result.reason },
		result.status === "skipped"
			? 409
			: result.reason === "dailyLimitReached"
				? 429
				: 422,
	);
};

export const handleManualRequest = async (
	request: Request,
	deps: ManualEndpointDependencies,
): Promise<Response | null> => {
	const route = matchRoute(new URL(request.url).pathname);
	if (route === null) return null;
	if (
		route.name === "manualCreationFailureList" &&
		!deps.featureFlags.has(MANUAL_REGENERATION_FAILURE_FEATURE_FLAG)
	)
		return null;
	if (request.method !== routeMethods[route.name])
		return new Response(null, { status: 405 });
	const viewer = await deps.viewerResolver(request);
	if (viewer === null) return json({ error: "unauthenticated" }, 401);
	if (viewer.accountStatus !== "active")
		return json({ error: "viewerNotActive" }, 403);
	const [first = "", second = ""] = route.parameters;
	switch (route.name) {
		case "manualList":
			return json(
				await deps.manualSummaryRepository.listManualSummariesByTenantId({
					tenantId: viewer.tenantId,
				}),
			);
		case "manualCreationFailureList":
			return json(
				await deps.manualGenerationFailureRepository.listManualCreationFailuresByTenantId(
					{ tenantId: viewer.tenantId },
				),
			);
		case "manualGet":
			return handleManualGet(deps, viewer, first as ManualId);
		case "manualVideoGet":
			return handleManualVideoGet(
				deps,
				viewer,
				first as ManualId,
				Number(second),
			);
		case "stepImageGet":
			return handleStepImageGet(
				deps,
				viewer,
				first as ManualId,
				Number(second),
				Number(route.parameters[2]),
			);
		case "voiceReuseUpdate":
			return handleVoiceReuseUpdate(deps, viewer, request, first as ManualId);
		case "manualFeedbackCreate":
			return handleManualFeedbackCreate(
				deps,
				viewer,
				request,
				first as ManualId,
				Number(second),
			);
		case "videoEditInstructionCreate":
			return handleVideoEditInstructionCreate(
				deps,
				viewer,
				request,
				first as ManualId,
				Number(second),
			);
		case "editedVideoSave":
			return handleEditedVideoSave(
				deps,
				viewer,
				request,
				first as ManualId,
				Number(second),
			);
		case "manualGenerate":
			return handleManualGenerate(deps, viewer, first);
	}
};
