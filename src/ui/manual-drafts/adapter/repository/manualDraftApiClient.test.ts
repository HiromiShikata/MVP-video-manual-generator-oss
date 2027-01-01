import { describe, expect, it } from "vitest";
import { WorkNoteApiError } from "../../../work-notes/domain/workNoteApiError";
import type { ManualDraftSavePayload } from "../../domain/manualDraftPayload";
import {
	fetchManualDraft,
	publishManualDraft,
	saveManualDraft,
} from "./manualDraftApiClient";

const jsonResponse = (status: number, body: unknown): Response =>
	new Response(JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json" },
	});

const draftBody = {
	manualDraft: {
		manualDraftId: "draft-sample",
		workId: "work-sample",
		workName: "架空の業務",
		createdByUserId: "user-sample",
		createdAt: "2027-01-01T00:00:00.000Z",
		publishedAt: null,
		prerequisites: [],
		steps: [],
		completionCriteria: [],
	},
};

describe("manualDraftApiClient", () => {
	it("reads the draft from the contract path", async () => {
		const requested: string[] = [];
		const fetcher = async (input: RequestInfo | URL) => {
			requested.push(String(input));
			return jsonResponse(200, draftBody);
		};
		const draft = await fetchManualDraft("draft/sample", fetcher);
		expect(requested).toEqual(["/api/manual-drafts/draft%2Fsample"]);
		expect(draft.manualDraftId).toBe("draft-sample");
	});

	it("sends the save payload with PUT and returns the saved draft", async () => {
		const payload: ManualDraftSavePayload = {
			prerequisites: [],
			steps: [
				{
					stepTitle: "架空の手順",
					stepBody: "架空の本文",
					workNoteIds: ["note-1"],
				},
			],
			completionCriteria: ["架空の完了の条件"],
		};
		let sent: { method?: string; body?: unknown } = {};
		const fetcher = async (_input: RequestInfo | URL, init?: RequestInit) => {
			sent = { method: init?.method, body: JSON.parse(String(init?.body)) };
			return jsonResponse(200, draftBody);
		};
		const draft = await saveManualDraft("draft-sample", payload, fetcher);
		expect(sent).toEqual({ method: "PUT", body: payload });
		expect(draft.workName).toBe("架空の業務");
	});

	it("publishes with POST and returns the manual id and version", async () => {
		let method: string | undefined;
		const fetcher = async (_input: RequestInfo | URL, init?: RequestInit) => {
			method = init?.method;
			return jsonResponse(201, {
				manualId: "manual-sample",
				manualVersionNumber: 1,
			});
		};
		const result = await publishManualDraft("draft-sample", fetcher);
		expect(method).toBe("POST");
		expect(result).toEqual({
			manualId: "manual-sample",
			manualVersionNumber: 1,
		});
	});

	it.each([
		{ status: 404, message: "マニュアルの案が見つかりません" },
		{ status: 403, message: "マニュアルの案が見つかりません" },
		{ status: 429, message: "AI の利用上限に達しました" },
		{
			status: 500,
			message: "通信に失敗しました。時間をおいてもう一度お試しください",
		},
	])("maps HTTP $status to a readable error", async ({ status, message }) => {
		const fetcher = async () => new Response("{}", { status });
		const error = await fetchManualDraft("draft-sample", fetcher).catch(
			(cause: unknown) => cause,
		);
		expect(error).toBeInstanceOf(WorkNoteApiError);
		expect((error as WorkNoteApiError).status).toBe(status);
		expect((error as Error).message).toBe(message);
	});

	it("keeps the next available time of a 429 response", async () => {
		const fetcher = async () =>
			jsonResponse(429, {
				error: "dailyLimitReached",
				availableAt: "2027-01-01T15:00:00.000Z",
			});
		const error = await publishManualDraft("draft-sample", fetcher).catch(
			(cause: unknown) => cause,
		);
		expect((error as WorkNoteApiError).availableAt).toBe(
			"2027-01-01T15:00:00.000Z",
		);
	});
});
