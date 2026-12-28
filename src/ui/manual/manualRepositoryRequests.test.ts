import { describe, expect, it, vi } from "vitest";
import {
	type ManualFetch,
	ManualRequestError,
	fetchManualDetail,
	fetchManualSummaries,
	postEditedVideo,
	postManualFeedback,
	postVideoEditInstruction,
} from "./manualRepositoryRequests";

const jsonResponse = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { "content-type": "application/json" },
	});

const fakeFetch = (response: Response) =>
	vi.fn(
		async (_input: string, _init?: RequestInit) => response,
	) as unknown as ManualFetch & ReturnType<typeof vi.fn>;

describe("manual repository requests", () => {
	it("lists manuals from the list route", async () => {
		const summaries = [
			{ manualId: "manual-1", workId: "work-1", workName: "Fictional work" },
		];
		const fetchFunction = fakeFetch(jsonResponse(summaries));
		const result = await fetchManualSummaries(fetchFunction);
		expect(fetchFunction.mock.calls[0][0]).toBe("/api/manuals");
		expect(result).toEqual(summaries);
	});

	it("fetches one manual detail with the encoded id", async () => {
		const detail = {
			manualId: "a b",
			workId: "w",
			sourceRecordingIds: [],
			videoEditInstructions: [],
			versions: [],
			document: null,
		};
		const fetchFunction = fakeFetch(jsonResponse(detail));
		const result = await fetchManualDetail(fetchFunction, "a b");
		expect(fetchFunction.mock.calls[0][0]).toBe("/api/manuals/a%20b");
		expect(result).toEqual(detail);
	});

	it.each([
		[
			"posts feedback as JSON to the version route",
			(fetchFunction: ManualFetch) =>
				postManualFeedback(fetchFunction, {
					manualId: "manual-1",
					manualVersionNumber: 2,
					feedbackText: "Fictional feedback",
				}),
			"/api/manuals/manual-1/versions/2/feedbacks",
			"POST",
			JSON.stringify({ feedbackText: "Fictional feedback" }),
		],
		[
			"posts a cut instruction to the video-edits route",
			(fetchFunction: ManualFetch) =>
				postVideoEditInstruction(fetchFunction, {
					manualId: "manual-1",
					manualVersionNumber: 2,
					editAction: "cut",
					startOffsetSeconds: 3,
					endOffsetSeconds: 9,
				}),
			"/api/manuals/manual-1/versions/2/video-edits",
			"POST",
			JSON.stringify({
				editAction: "cut",
				startOffsetSeconds: 3,
				endOffsetSeconds: 9,
			}),
		],
	])("%s", async (_name, run, expectedUrl, expectedMethod, expectedBody) => {
		const fetchFunction = fakeFetch(new Response(null, { status: 201 }));
		await run(fetchFunction);
		const [url, init] = fetchFunction.mock.calls[0];
		expect(url).toBe(expectedUrl);
		expect(init?.method).toBe(expectedMethod);
		expect(init?.body).toBe(expectedBody);
	});

	it("uploads the edited WebM as the request body and returns the new version number", async () => {
		const webm = new Blob([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3])], {
			type: "video/webm",
		});
		const fetchFunction = fakeFetch(
			jsonResponse({ manualVersionNumber: 3 }, 201),
		);
		const result = await postEditedVideo(fetchFunction, {
			manualId: "manual-1",
			sourceManualVersionNumber: 2,
			webm,
			voiceIncluded: false,
		});
		const [url, init] = fetchFunction.mock.calls[0];
		expect(url).toBe(
			"/api/manuals/manual-1/versions/2/edited-video?voiceIncluded=false",
		);
		expect(init?.method).toBe("POST");
		expect(init?.headers).toEqual({ "content-type": "video/webm" });
		expect(init?.body).toBe(webm);
		expect(result).toEqual({ manualVersionNumber: 3 });
	});

	it.each([
		[429, "dailyLimitReached"],
		[422, "noOccurrences"],
		[500, null],
	])(
		"throws a ManualRequestError carrying status %i and reason %s",
		async (status, reason) => {
			const response =
				status === 500
					? new Response("boom", { status })
					: jsonResponse({ error: reason }, status);
			const failing = fakeFetch(response);
			const error = await postManualFeedback(failing, {
				manualId: "manual-1",
				manualVersionNumber: 1,
				feedbackText: "x",
			}).catch((caught: unknown) => caught);
			expect(error).toBeInstanceOf(ManualRequestError);
			expect(error).toMatchObject({ status, reason });
		},
	);
});
