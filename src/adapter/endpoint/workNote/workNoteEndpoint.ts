import type { User } from "../../../domain/user/User";
import type { WorkNoteInputKind } from "../../../domain/work/WorkNote";
import {
	type AudioReadResult,
	createWorkNoteForViewer,
	listWorkNotes,
	listWorkNoteWorks,
	transcribeWorkNoteAudioForViewer,
	type WorkNoteTarget,
	type WorkNoteUseCaseDependencies,
	type WorkNoteWithNames,
} from "../../../usecase/workNote/workNoteUseCases";
import { supportedWorkNoteAudioMimeTypes } from "../../openai/OpenAiWorkNoteTranscriber";
import { readRequestBodyWithinLimit } from "../recording/requestBodyWithinLimit";

export const workNoteAudioMaximumBytes = 10 * 1024 * 1024;

export type WorkNoteEndpointDependencies = {
	viewerResolver: (request: Request) => Promise<User | null>;
	workNote: WorkNoteUseCaseDependencies;
	transcription: Parameters<typeof transcribeWorkNoteAudioForViewer>[0];
};

const workNotePaths = new Set([
	"/api/work-note-works",
	"/api/work-notes",
	"/api/work-note-transcriptions",
]);

export const isWorkNotePath = (pathname: string): boolean =>
	workNotePaths.has(pathname);

const jsonError = (error: string, status: number): Response =>
	Response.json({ error }, { status });

const readJsonObject = async (
	request: Request,
): Promise<Record<string, unknown> | null> => {
	try {
		const body: unknown = await request.json();
		if (typeof body === "object" && body !== null && !Array.isArray(body))
			return body as Record<string, unknown>;
		return null;
	} catch {
		return null;
	}
};

const readWorkNoteTarget = (
	body: Record<string, unknown>,
): WorkNoteTarget | null => {
	const hasWorkId = "workId" in body;
	const hasNewWorkName = "newWorkName" in body;
	if (hasWorkId === hasNewWorkName) return null;
	if (hasWorkId)
		return typeof body.workId === "string" ? { workId: body.workId } : null;
	return typeof body.newWorkName === "string"
		? { newWorkName: body.newWorkName }
		: null;
};

const toWorkNoteResponse = (workNote: WorkNoteWithNames) => ({
	workNoteId: workNote.workNoteId,
	workId: workNote.workId,
	workName: workNote.workName,
	authorUserId: workNote.authorUserId,
	authorDisplayName: workNote.authorDisplayName,
	inputKind: workNote.inputKind,
	noteText: workNote.noteText,
	createdAt: workNote.createdAt,
});

const readWorkNoteAudio = async (
	request: Request,
): Promise<AudioReadResult> => {
	const mimeType =
		(request.headers.get("content-type") ?? "")
			.split(";")[0]
			?.trim()
			.toLowerCase() ?? "";
	if (!supportedWorkNoteAudioMimeTypes.has(mimeType))
		return { status: "unsupportedMediaType" };
	const audioBytes = await readRequestBodyWithinLimit(
		request,
		workNoteAudioMaximumBytes,
	);
	if (audioBytes === null) return { status: "tooLarge" };
	if (audioBytes.byteLength === 0) return { status: "empty" };
	return { status: "ok", audioBytes, audioMimeType: mimeType };
};

const handleWorkNoteWorks = async (
	request: Request,
	viewer: User,
	dependencies: WorkNoteEndpointDependencies,
): Promise<Response> => {
	if (request.method !== "GET") return jsonError("methodNotAllowed", 405);
	const result = await listWorkNoteWorks(dependencies.workNote)(viewer);
	if (result.status === "forbidden") return jsonError("viewerNotActive", 403);
	return Response.json({
		works: result.works.map((work) => ({
			workId: work.workId,
			workName: work.workName,
			workOrigin: work.workOrigin,
			workNoteCount: work.workNoteCount,
			manualId: work.manualId,
			manualDraftId: work.manualDraftId,
		})),
	});
};

const handleWorkNotes = async (
	request: Request,
	viewer: User,
	dependencies: WorkNoteEndpointDependencies,
): Promise<Response> => {
	if (request.method === "GET") {
		const workId = new URL(request.url).searchParams.get("workId");
		if (workId === null || workId === "")
			return jsonError("workIdRequired", 400);
		const result = await listWorkNotes(dependencies.workNote)(viewer, workId);
		if (result.status === "forbidden") return jsonError("viewerNotActive", 403);
		if (result.status === "workNotFound") return jsonError("workNotFound", 404);
		return Response.json({
			workNotes: result.workNotes.map(toWorkNoteResponse),
		});
	}
	if (request.method !== "POST") return jsonError("methodNotAllowed", 405);

	const body = await readJsonObject(request);
	if (body === null) return jsonError("invalidJson", 400);
	const target = readWorkNoteTarget(body);
	if (target === null) return jsonError("invalidWorkTarget", 400);
	if (body.inputKind !== "text" && body.inputKind !== "voice")
		return jsonError("invalidInputKind", 400);
	if (typeof body.noteText !== "string")
		return jsonError("invalidNoteText", 400);

	const result = await createWorkNoteForViewer(dependencies.workNote)(viewer, {
		target,
		inputKind: body.inputKind as WorkNoteInputKind,
		noteText: body.noteText,
	});
	switch (result.status) {
		case "forbidden":
			return jsonError("forbidden", 403);
		case "workNotFound":
			return jsonError("workNotFound", 404);
		case "invalid":
			return jsonError(result.reason, 400);
		case "created":
			return Response.json(
				{ workNote: toWorkNoteResponse(result.workNote) },
				{ status: 201 },
			);
	}
};

const handleWorkNoteTranscriptions = async (
	request: Request,
	viewer: User,
	dependencies: WorkNoteEndpointDependencies,
): Promise<Response> => {
	if (request.method !== "POST") return jsonError("methodNotAllowed", 405);
	const result = await transcribeWorkNoteAudioForViewer(
		dependencies.transcription,
	)(viewer, () => readWorkNoteAudio(request));
	switch (result.status) {
		case "forbidden":
			return jsonError("forbidden", 403);
		case "unsupportedMediaType":
			return jsonError("unsupportedMediaType", 415);
		case "tooLarge":
			return jsonError("audioTooLarge", 413);
		case "empty":
			return jsonError("emptyAudio", 400);
		case "limitReached":
			return Response.json(
				{ error: "dailyLimitReached", availableAt: result.availableAt },
				{ status: 429 },
			);
		case "transcribed":
			return Response.json({ transcriptText: result.transcriptText });
	}
};

export const handleWorkNoteRequest = async (
	request: Request,
	dependencies: WorkNoteEndpointDependencies,
): Promise<Response | null> => {
	const pathname = new URL(request.url).pathname;
	if (!isWorkNotePath(pathname)) return null;
	const viewer = await dependencies.viewerResolver(request);
	if (viewer === null) return jsonError("unauthenticated", 401);
	if (pathname === "/api/work-note-works")
		return handleWorkNoteWorks(request, viewer, dependencies);
	if (pathname === "/api/work-notes")
		return handleWorkNotes(request, viewer, dependencies);
	return handleWorkNoteTranscriptions(request, viewer, dependencies);
};
