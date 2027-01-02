import { describe, expect, it } from "vitest";
import {
	createWorkNote,
	fetchWorkNotes,
	fetchWorkNoteWorks,
	WorkNoteApiError,
} from "./workNoteApiClient";

const jsonResponse = (status: number, body: unknown): Response =>
	new Response(JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json" },
	});

describe("workNoteApiClient", () => {
	it.each([
		{ status: 403, message: "この業務メモを表示する権限がありません" },
		{ status: 404, message: "この業務メモを表示する権限がありません" },
		{ status: 429, message: "AI の利用上限に達しました" },
		{
			status: 500,
			message: "通信に失敗しました。時間をおいてもう一度お試しください",
		},
	])("maps HTTP $status to a readable error", async ({ status, message }) => {
		const fetcher = async () => new Response("{}", { status });
		const error = await fetchWorkNoteWorks(fetcher).catch(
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
				availableAt: "2027-01-01T00:00:00.000Z",
			});
		const error = await createWorkNote(
			{ newWorkName: "架空の業務" },
			{ inputKind: "text", noteText: "メモ" },
			fetcher,
		).catch((cause: unknown) => cause);
		expect(error).toBeInstanceOf(WorkNoteApiError);
		expect((error as WorkNoteApiError).availableAt).toBe(
			"2027-01-01T00:00:00.000Z",
		);
	});

	it("has no next available time when a 429 response carries none", async () => {
		const fetcher = async () => new Response("{}", { status: 429 });
		const error = await fetchWorkNoteWorks(fetcher).catch(
			(cause: unknown) => cause,
		);
		expect((error as WorkNoteApiError).availableAt).toBeNull();
	});

	it("requests the work list and returns its body", async () => {
		const requested: string[] = [];
		const fetcher = async (input: RequestInfo | URL) => {
			requested.push(String(input));
			return jsonResponse(200, { works: [] });
		};
		await expect(fetchWorkNoteWorks(fetcher)).resolves.toEqual({ works: [] });
		expect(requested).toEqual(["/api/work-note-works"]);
	});

	it.each([
		{ workId: "work-a", expectedUrl: "/api/work-notes?workId=work-a" },
		{ workId: "work a/1", expectedUrl: "/api/work-notes?workId=work%20a%2F1" },
	])(
		"encodes the workId in the note list URL for $workId",
		async ({ workId, expectedUrl }) => {
			const requested: string[] = [];
			const fetcher = async (input: RequestInfo | URL) => {
				requested.push(String(input));
				return jsonResponse(200, { workNotes: [] });
			};
			await fetchWorkNotes(workId, fetcher);
			expect(requested).toEqual([expectedUrl]);
		},
	);

	it("posts a note with either a work id or a new work name", async () => {
		const bodies: unknown[] = [];
		const fetcher = async (_input: RequestInfo | URL, init?: RequestInit) => {
			bodies.push(JSON.parse(String(init?.body)));
			return jsonResponse(201, { workNote: { workId: "work-new" } });
		};
		await createWorkNote(
			{ newWorkName: "架空の業務" },
			{ inputKind: "text", noteText: "メモ" },
			fetcher,
		);
		await createWorkNote(
			{ workId: "work-a" },
			{ inputKind: "voice", noteText: "メモ" },
			fetcher,
		);
		expect(bodies).toEqual([
			{ newWorkName: "架空の業務", inputKind: "text", noteText: "メモ" },
			{ workId: "work-a", inputKind: "voice", noteText: "メモ" },
		]);
	});
});
