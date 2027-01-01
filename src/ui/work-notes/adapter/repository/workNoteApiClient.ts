import { WorkNoteApiError } from "../../domain/workNoteApiError";
import type {
	WorkNoteInputKind,
	WorkNoteResponse,
	WorkNotesResponse,
	WorkNoteWorksResponse,
} from "../../domain/workNotePayload";

export type WorkNoteApiFetcher = (
	input: RequestInfo | URL,
	init?: RequestInit,
) => Promise<Response>;

export { WorkNoteApiError } from "../../domain/workNoteApiError";

export type WorkNoteTarget = { workId: string } | { newWorkName: string };

const messageOfFailedStatus = (status: number): string => {
	if (status === 403 || status === 404)
		return "この業務メモを表示する権限がありません";
	if (status === 429) return "AI の利用上限に達しました";
	if (status === 502)
		return "AI が結果を作れませんでした。メモを直すか、時間をおいてもう一度お試しください";
	return "通信に失敗しました。時間をおいてもう一度お試しください";
};

const readAvailableAt = async (response: Response): Promise<string | null> => {
	if (response.status !== 429) return null;
	const body = (await response.json().catch(() => null)) as {
		availableAt?: unknown;
	} | null;
	return typeof body?.availableAt === "string" ? body.availableAt : null;
};

const readJsonOrThrow = async <T>(response: Response): Promise<T> => {
	if (!response.ok)
		throw new WorkNoteApiError(
			response.status,
			messageOfFailedStatus(response.status),
			await readAvailableAt(response),
		);
	return (await response.json()) as T;
};

export const fetchWorkNoteWorks = async (
	fetcher: WorkNoteApiFetcher = fetch,
): Promise<WorkNoteWorksResponse> =>
	readJsonOrThrow<WorkNoteWorksResponse>(await fetcher("/api/work-note-works"));

export const fetchWorkNotes = async (
	workId: string,
	fetcher: WorkNoteApiFetcher = fetch,
): Promise<WorkNotesResponse> =>
	readJsonOrThrow<WorkNotesResponse>(
		await fetcher(`/api/work-notes?workId=${encodeURIComponent(workId)}`),
	);

export const createWorkNote = async (
	target: WorkNoteTarget,
	input: { inputKind: WorkNoteInputKind; noteText: string },
	fetcher: WorkNoteApiFetcher = fetch,
): Promise<WorkNoteResponse> => {
	const response = await fetcher("/api/work-notes", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ ...target, ...input }),
	});
	const body = await readJsonOrThrow<{ workNote: WorkNoteResponse }>(response);
	return body.workNote;
};

export const transcribeWorkNoteVoice = async (
	audio: Blob,
	fetcher: WorkNoteApiFetcher = fetch,
): Promise<string> => {
	const response = await fetcher("/api/work-note-transcriptions", {
		method: "POST",
		headers: { "Content-Type": audio.type || "application/octet-stream" },
		body: audio,
	});
	const body = await readJsonOrThrow<{ transcriptText: string }>(response);
	return body.transcriptText;
};

export const createManualDraft = async (
	workId: string,
	fetcher: WorkNoteApiFetcher = fetch,
): Promise<string> => {
	const response = await fetcher(
		`/api/works/${encodeURIComponent(workId)}/manual-drafts`,
		{ method: "POST" },
	);
	const body = await readJsonOrThrow<{
		manualDraft: { manualDraftId: string };
	}>(response);
	return body.manualDraft.manualDraftId;
};
