import { WorkNoteApiError } from "../../../work-notes/domain/workNoteApiError";
import type {
	ManualDraftPublishResponse,
	ManualDraftResponse,
	ManualDraftSavePayload,
} from "../../domain/manualDraftPayload";

export type ManualDraftApiFetcher = (
	input: RequestInfo | URL,
	init?: RequestInit,
) => Promise<Response>;

const manualDraftPath = (manualDraftId: string): string =>
	`/api/manual-drafts/${encodeURIComponent(manualDraftId)}`;

const messageOfFailedStatus = (status: number): string => {
	if (status === 403 || status === 404) return "マニュアルの案が見つかりません";
	if (status === 429) return "AI の利用上限に達しました";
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

export const fetchManualDraft = async (
	manualDraftId: string,
	fetcher: ManualDraftApiFetcher = fetch,
): Promise<ManualDraftResponse> => {
	const body = await readJsonOrThrow<{ manualDraft: ManualDraftResponse }>(
		await fetcher(manualDraftPath(manualDraftId)),
	);
	return body.manualDraft;
};

export const saveManualDraft = async (
	manualDraftId: string,
	payload: ManualDraftSavePayload,
	fetcher: ManualDraftApiFetcher = fetch,
): Promise<ManualDraftResponse> => {
	const body = await readJsonOrThrow<{ manualDraft: ManualDraftResponse }>(
		await fetcher(manualDraftPath(manualDraftId), {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(payload),
		}),
	);
	return body.manualDraft;
};

export const publishManualDraft = async (
	manualDraftId: string,
	fetcher: ManualDraftApiFetcher = fetch,
): Promise<ManualDraftPublishResponse> =>
	readJsonOrThrow<ManualDraftPublishResponse>(
		await fetcher(`${manualDraftPath(manualDraftId)}/publish`, {
			method: "POST",
		}),
	);
