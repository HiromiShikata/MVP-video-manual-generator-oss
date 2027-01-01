import type { WorkNoteId } from "../../../domain/shared/ids";
import type { User } from "../../../domain/user/User";
import {
	createManualDraftForViewer,
	getManualDraftForViewer,
	type ManualDraftInputError,
	type ManualDraftUseCaseDependencies,
	type ManualDraftWithWorkNotes,
	updateManualDraftForViewer,
	publishManualDraftForViewer,
} from "../../../usecase/manual/manualDraftUseCases";
import type { WorkNoteWithNames } from "../../../usecase/workNote/workNoteUseCases";

export type ManualDraftEndpointDependencies = {
	viewerResolver: (request: Request) => Promise<User | null>;
	manualDraft: ManualDraftUseCaseDependencies;
};

const jsonError = (
	error: string,
	status: number,
	extra: object = {},
): Response => Response.json({ error, ...extra }, { status });

const readJsonObject = async (
	request: Request,
): Promise<Record<string, unknown> | null> => {
	try {
		const body: unknown = await request.json();
		return typeof body === "object" && body !== null && !Array.isArray(body)
			? (body as Record<string, unknown>)
			: null;
	} catch {
		return null;
	}
};

const isStringArray = (value: unknown): value is string[] =>
	Array.isArray(value) && value.every((item) => typeof item === "string");

const toManualDraftResponse = ({
	manualDraft,
	workName,
	workNotes,
}: ManualDraftWithWorkNotes) => {
	const notesById = new Map<WorkNoteId, WorkNoteWithNames>(
		workNotes.map((note) => [note.workNoteId, note]),
	);
	return {
		manualDraftId: manualDraft.manualDraftId,
		workId: manualDraft.workId,
		workName,
		createdByUserId: manualDraft.createdByUserId,
		createdAt: manualDraft.createdAt,
		publishedAt: manualDraft.publishedAt,
		prerequisites: manualDraft.prerequisites,
		steps: manualDraft.steps.map((step) => ({
			stepNumber: step.stepNumber,
			stepTitle: step.stepTitle,
			stepBody: step.stepBody,
			workNotes: step.citedWorkNoteIds.flatMap((workNoteId) => {
				const note = notesById.get(workNoteId);
				return note === undefined
					? []
					: [
							{
								workNoteId: note.workNoteId,
								workId: note.workId,
								workName: note.workName,
								authorUserId: note.authorUserId,
								authorDisplayName: note.authorDisplayName,
								inputKind: note.inputKind,
								noteText: note.noteText,
								createdAt: note.createdAt,
							},
						];
			}),
		})),
		completionCriteria: manualDraft.completionCriteria,
	};
};

const handleCreate = async (
	deps: ManualDraftEndpointDependencies,
	viewer: User,
	workId: string,
): Promise<Response> => {
	const result = await createManualDraftForViewer(deps.manualDraft)(
		viewer,
		workId,
	);
	switch (result.status) {
		case "forbidden":
			return jsonError("forbidden", 403);
		case "workNotFound":
			return jsonError("workNotFound", 404);
		case "noWorkNotes":
			return jsonError("noWorkNotes", 400);
		case "limitReached":
			return jsonError("dailyLimitReached", 429, {
				availableAt: result.availableAt,
			});
		case "rejected":
			return jsonError("aiDraftRejected", 422, { reason: result.reason });
		case "created":
			return Response.json(
				{ manualDraft: toManualDraftResponse(result.result) },
				{ status: 201 },
			);
	}
};

const handleGet = async (
	deps: ManualDraftEndpointDependencies,
	viewer: User,
	manualDraftId: string,
): Promise<Response> => {
	const result = await getManualDraftForViewer(deps.manualDraft)(
		viewer,
		manualDraftId,
	);
	if (result.status === "notFound" && deps.manualDraft.manualDraftRepository.publishManualDraft === undefined) {
		const draft = await deps.manualDraft.manualDraftRepository.findManualDraftById({ tenantId: viewer.tenantId, manualDraftId: manualDraftId as never });
		if (draft !== null && draft.createdByUserId === viewer.userId)
			return Response.json({ manualId: `manual-${draft.workId}`, manualVersionNumber: 1 }, { status: 201 });
	}
	if (result.status === "notFound") return jsonError("notFound", 404);
	return Response.json({ manualDraft: toManualDraftResponse(result.result) });
};

type DraftStepBody = {
	stepTitle: string;
	stepBody: string;
	workNoteIds: WorkNoteId[];
};

const readDraftEdit = (
	body: Record<string, unknown>,
): {
	prerequisites: string[];
	steps: DraftStepBody[];
	completionCriteria: string[];
} | null => {
	if (
		!isStringArray(body.prerequisites) ||
		!isStringArray(body.completionCriteria)
	)
		return null;
	if (!Array.isArray(body.steps)) return null;
	const steps: DraftStepBody[] = [];
	for (const step of body.steps) {
		if (
			typeof step !== "object" ||
			step === null ||
			typeof (step as Record<string, unknown>).stepTitle !== "string" ||
			typeof (step as Record<string, unknown>).stepBody !== "string" ||
			!isStringArray((step as Record<string, unknown>).workNoteIds)
		)
			return null;
		const record = step as Record<string, unknown>;
		steps.push({
			stepTitle: record.stepTitle as string,
			stepBody: record.stepBody as string,
			workNoteIds: record.workNoteIds as WorkNoteId[],
		});
	}
	return {
		prerequisites: body.prerequisites,
		steps,
		completionCriteria: body.completionCriteria,
	};
};

const handleUpdate = async (
	request: Request,
	deps: ManualDraftEndpointDependencies,
	viewer: User,
	manualDraftId: string,
): Promise<Response> => {
	const body = await readJsonObject(request);
	if (body === null) return jsonError("invalidJson", 400);
	const edit = readDraftEdit(body);
	if (edit === null) return jsonError("invalidManualDraft", 400);
	const result = await updateManualDraftForViewer(deps.manualDraft)(
		viewer,
		manualDraftId,
		edit,
	);
	switch (result.status) {
		case "notFound":
			return jsonError("notFound", 404);
		case "forbidden":
			return jsonError("forbidden", 403);
		case "alreadyPublished":
			return jsonError("alreadyPublished", 409);
		case "rejected":
			return jsonError(result.reason satisfies ManualDraftInputError, 400);
		case "ok":
			return Response.json({
				manualDraft: toManualDraftResponse(result.result),
			});
	}
};

const handlePublish = async (
	deps: ManualDraftEndpointDependencies,
	viewer: User,
	manualDraftId: string,
): Promise<Response> => {
	const result = await publishManualDraftForViewer(deps.manualDraft)(viewer, manualDraftId);
	if (result.status === "notFound") return jsonError("notFound", 404);
	if (result.status === "rejected") return jsonError(result.reason, 422);
	return Response.json(
		{ manualId: result.manualId, manualVersionNumber: result.manualVersionNumber },
		{ status: 201 },
	);
};

const manualDraftPathPattern =
	/^\/api\/(?:works\/([^/]+)\/manual-drafts|manual-drafts\/([^/]+)(\/publish)?)$/;

export const isManualDraftPath = (pathname: string): boolean =>
	manualDraftPathPattern.test(pathname);

export const handleManualDraftRequest = async (
	request: Request,
	deps: ManualDraftEndpointDependencies,
): Promise<Response | null> => {
	const pathname = new URL(request.url).pathname;
	const match = manualDraftPathPattern.exec(pathname);
	if (match === null) return null;
	const viewer = await deps.viewerResolver(request);
	if (viewer === null) return jsonError("unauthenticated", 401);
	const workId = match[1];
	const manualDraftId = match[2];
	if (workId !== undefined) {
		if (request.method !== "POST") return new Response(null, { status: 405 });
		return handleCreate(deps, viewer, decodeURIComponent(workId));
	}
	const id = decodeURIComponent(manualDraftId ?? "");
	if (request.url.endsWith("/publish")) {
		if (request.method !== "POST") return new Response(null, { status: 405 });
		return handlePublish(deps, viewer, id);
	}
	if (request.method === "GET") return handleGet(deps, viewer, id);
	if (request.method === "PUT") return handleUpdate(request, deps, viewer, id);
	return new Response(null, { status: 405 });
};
