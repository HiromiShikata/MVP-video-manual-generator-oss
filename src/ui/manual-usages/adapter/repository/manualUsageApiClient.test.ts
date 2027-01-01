import { describe, expect, it } from "vitest";
import { ManualUsageApiError } from "../../domain/manualUsageApiError";
import {
	createManualUsage,
	fetchManualUsageSource,
	fetchManualUsageSummary,
} from "./manualUsageApiClient";

const jsonResponse = (status: number, body: unknown): Response =>
	new Response(JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json" },
	});

const recordedFetcher =
	(response: Response) =>
	async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
		recorded.push({
			url: String(input),
			method: init?.method ?? "GET",
			body: init?.body ?? null,
		});
		return response;
	};

let recorded: { url: string; method: string; body: BodyInit | null }[] = [];

describe("manualUsageApiClient requests", () => {
	it.each([
		{
			name: "posts a completed usage to the version path",
			call: (fetcher: typeof fetch) =>
				createManualUsage(
					"manual-sample-1",
					2,
					{ usageResult: "completed", stuckStepNumber: null },
					fetcher,
				),
			expectedUrl: "/api/manuals/manual-sample-1/versions/2/usages",
			expectedMethod: "POST",
			expectedBody: { usageResult: "completed", stuckStepNumber: null },
			status: 201,
			responseBody: { manualUsageId: "usage-sample-1" },
			expectedResult: "usage-sample-1",
		},
		{
			name: "posts a stuck usage with the step number",
			call: (fetcher: typeof fetch) =>
				createManualUsage(
					"manual-sample-1",
					3,
					{ usageResult: "stuck", stuckStepNumber: 4 },
					fetcher,
				),
			expectedUrl: "/api/manuals/manual-sample-1/versions/3/usages",
			expectedMethod: "POST",
			expectedBody: { usageResult: "stuck", stuckStepNumber: 4 },
			status: 201,
			responseBody: { manualUsageId: "usage-sample-2" },
			expectedResult: "usage-sample-2",
		},
	])(
		"$name",
		async ({
			call,
			expectedUrl,
			expectedMethod,
			expectedBody,
			status,
			responseBody,
			expectedResult,
		}) => {
			recorded = [];
			const result = await call(
				recordedFetcher(jsonResponse(status, responseBody)) as typeof fetch,
			);
			expect(result).toBe(expectedResult);
			expect(recorded[0]?.url).toBe(expectedUrl);
			expect(recorded[0]?.method).toBe(expectedMethod);
			expect(JSON.parse(String(recorded[0]?.body))).toEqual(expectedBody);
		},
	);

	it.each([
		{ status: 403, message: "このマニュアルの利用を記録する権限がありません" },
		{ status: 404, message: "このマニュアルが見つかりません" },
		{
			status: 500,
			message: "通信に失敗しました。時間をおいてもう一度お試しください",
		},
	])(
		"maps a $status response on record to a failure message",
		async ({ status, message }) => {
			recorded = [];
			const error = await createManualUsage(
				"manual-sample-1",
				1,
				{ usageResult: "completed", stuckStepNumber: null },
				recordedFetcher(jsonResponse(status, {})) as typeof fetch,
			).catch((caught: unknown) => caught);
			expect(error).toBeInstanceOf(ManualUsageApiError);
			expect((error as ManualUsageApiError).status).toBe(status);
			expect((error as ManualUsageApiError).message).toBe(message);
		},
	);

	it("reads the usage summary from the summary path", async () => {
		recorded = [];
		const summary = {
			manualId: "manual-sample-1",
			readerCount: 1,
			usageUserCount: 1,
			usageCount: 2,
			mostFrequentStuckStepNumber: null,
			mostFrequentStuckCount: 0,
		};
		const result = await fetchManualUsageSummary(
			"manual-sample-1",
			recordedFetcher(jsonResponse(200, summary)) as typeof fetch,
		);
		expect(result).toEqual(summary);
		expect(recorded[0]?.url).toBe("/api/manuals/manual-sample-1/usage-summary");
	});

	it.each([
		{
			name: "takes the highest version number and the steps of the document",
			body: {
				versions: [
					{ manualVersionNumber: 1 },
					{ manualVersionNumber: 3 },
					{ manualVersionNumber: 2 },
				],
				document: { steps: [{ stepNumber: 1, instruction: "架空の手順" }] },
			},
			expected: {
				latestVersionNumber: 3,
				steps: [{ stepNumber: 1, instruction: "架空の手順" }],
			},
		},
		{
			name: "returns no version and no steps when the manual has none",
			body: { versions: [], document: null },
			expected: { latestVersionNumber: null, steps: [] },
		},
	])("$name", async ({ body, expected }) => {
		const result = await fetchManualUsageSource(
			"manual-sample-1",
			recordedFetcher(jsonResponse(200, body)) as typeof fetch,
		);
		expect(result).toEqual(expected);
	});
});
