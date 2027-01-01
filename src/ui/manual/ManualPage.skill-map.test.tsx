import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ManualPage } from "./index";

const manualDetail = {
	manualId: "manual-1",
	workId: "work-1",
	sourceRecordingIds: [],
	videoEditInstructions: [],
	versions: [
		{
			manualVersionNumber: 3,
			createdAt: "2026-12-01T00:00:00Z",
			artifactKinds: ["document"],
			feedbacks: [],
		},
	],
	document: {
		prerequisites: [],
		completionCriteria: "請求書を登録する",
		steps: [
			{
				stepNumber: 1,
				instruction: "請求書を開く",
				sceneRecordingOffsetSeconds: 0,
				sceneImageUrl: null,
			},
		],
	},
	voiceReuseAllowed: false,
	canChangeVoiceReuse: false,
};

const question = {
	manualQuestionId: "question-1",
	manualId: "manual-1",
	manualName: "請求書の登録",
	manualVersionNumber: 3,
	stepNumber: 1,
	stepTitle: "請求書を開く",
	questionText: "どのフォルダを開くか",
	askedByUserId: "user-2",
	askedByUserName: "林 翔太",
	askedAt: "2026-12-14T00:00:00Z",
	answer: null,
	canAnswer: false,
};

describe("ManualPage with the skill-map flag on", () => {
	afterEach(() => vi.restoreAllMocks());

	const stubManualPage = () => {
		const requests: { url: string; method: string; body: unknown }[] = [];
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
			const requestUrl = input instanceof Request ? input.url : String(input);
			const method = init?.method ?? "GET";
			requests.push({
				url: requestUrl,
				method,
				body:
					init?.body === undefined ? undefined : JSON.parse(String(init.body)),
			});
			if (requestUrl.endsWith("/api/manuals"))
				return Response.json([
					{ manualId: "manual-1", workId: "work-1", workName: "請求書の登録" },
				]);
			if (requestUrl.endsWith("/api/manual-reading-statuses"))
				return Response.json({
					readingStatuses: [
						{
							manualId: "manual-1",
							currentVersionNumber: 3,
							viewerReadAt: null,
						},
					],
				});
			if (requestUrl.endsWith("/api/manuals/manual-1/reading-status"))
				return Response.json({ currentVersionNumber: 3, viewerReadAt: null });
			if (requestUrl.endsWith("/api/manuals/manual-1/questions")) {
				if (method === "POST")
					return Response.json({ manualQuestionId: "q-new" }, { status: 201 });
				return Response.json({ questions: [question] });
			}
			if (requestUrl.endsWith("/api/manuals/manual-1/versions/3/readings"))
				return Response.json(
					{ readAt: "2026-12-30T01:00:00Z" },
					{ status: 201 },
				);
			if (requestUrl.endsWith("/api/manuals/manual-1"))
				return Response.json(manualDetail);
			if (requestUrl.endsWith("/api/manuals/manual-1/video"))
				return new Response(null, { status: 404 });
			throw new Error(`unexpected request ${method} ${requestUrl}`);
		});
		return requests;
	};

	it("shows the reading state and the step question", async () => {
		stubManualPage();
		render(<ManualPage selectedManualId="manual-1" skillMapEnabled />);
		await waitFor(() =>
			expect(screen.getByText("版 3・未読")).toBeInTheDocument(),
		);
		expect(screen.getByText("未読")).toBeInTheDocument();
		expect(screen.getByText("どのフォルダを開くか")).toBeInTheDocument();
		expect(screen.queryByRole("textbox", { name: "質問" })).toBeNull();
	});

	it("posts a reading and shows the read date", async () => {
		const requests = stubManualPage();
		render(<ManualPage selectedManualId="manual-1" skillMapEnabled />);
		await waitFor(() =>
			expect(screen.getByText("版 3・未読")).toBeInTheDocument(),
		);
		fireEvent.click(screen.getByRole("button", { name: "読み終えた" }));
		await waitFor(() =>
			expect(
				screen.getByRole("button", { name: /請求書の登録/ }),
			).toHaveTextContent("版 3・読了 2026/12/30"),
		);
		expect(
			requests.some(
				(request) =>
					request.method === "POST" &&
					request.url.endsWith("/api/manuals/manual-1/versions/3/readings"),
			),
		).toBe(true);
	});

	it("posts a question under the step", async () => {
		const requests = stubManualPage();
		render(<ManualPage selectedManualId="manual-1" skillMapEnabled />);
		await waitFor(() =>
			expect(screen.getByText("版 3・未読")).toBeInTheDocument(),
		);
		fireEvent.click(screen.getByRole("button", { name: "質問する" }));
		fireEvent.change(screen.getByLabelText("質問"), {
			target: { value: "フォルダの場所" },
		});
		fireEvent.click(screen.getByRole("button", { name: "質問する" }));
		await waitFor(() =>
			expect(
				requests.find(
					(request) =>
						request.method === "POST" &&
						request.url.endsWith("/api/manuals/manual-1/questions"),
				),
			).toEqual(
				expect.objectContaining({
					body: {
						manualVersionNumber: 3,
						stepNumber: 1,
						questionText: "フォルダの場所",
					},
				}),
			),
		);
	});

	it("does not show a question asked on an older manual version under the latest version's step", async () => {
		const olderQuestion = {
			...question,
			manualQuestionId: "question-old",
			manualVersionNumber: 2,
			questionText: "古い版の質問",
		};
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const requestUrl = input instanceof Request ? input.url : String(input);
			if (requestUrl.endsWith("/api/manuals"))
				return Response.json([
					{ manualId: "manual-1", workId: "work-1", workName: "請求書の登録" },
				]);
			if (requestUrl.endsWith("/api/manual-reading-statuses"))
				return Response.json({
					readingStatuses: [
						{
							manualId: "manual-1",
							currentVersionNumber: 3,
							viewerReadAt: null,
						},
					],
				});
			if (requestUrl.endsWith("/api/manuals/manual-1/reading-status"))
				return Response.json({ currentVersionNumber: 3, viewerReadAt: null });
			if (requestUrl.endsWith("/api/manuals/manual-1/questions"))
				return Response.json({ questions: [olderQuestion, question] });
			if (requestUrl.endsWith("/api/manuals/manual-1"))
				return Response.json(manualDetail);
			if (requestUrl.endsWith("/api/manuals/manual-1/video"))
				return new Response(null, { status: 404 });
			throw new Error(`unexpected request ${requestUrl}`);
		});
		render(<ManualPage selectedManualId="manual-1" skillMapEnabled />);
		await waitFor(() =>
			expect(screen.getByText("どのフォルダを開くか")).toBeInTheDocument(),
		);
		expect(screen.queryByText("古い版の質問")).toBeNull();
	});

	it.each([
		{
			name: "reading status request fails",
			failedRequest: "/api/manuals/manual-1/reading-status",
		},
		{
			name: "questions request fails",
			failedRequest: "/api/manuals/manual-1/questions",
		},
		{
			name: "reading status and questions requests succeed",
			failedRequest: null,
		},
	])("shows an alert when $name", async ({ failedRequest }) => {
		const requestedUrls: string[] = [];
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
			const requestUrl = input instanceof Request ? input.url : String(input);
			const method = init?.method ?? "GET";
			requestedUrls.push(`${method} ${requestUrl}`);
			if (requestUrl.endsWith("/api/manuals"))
				return Response.json([
					{ manualId: "manual-1", workId: "work-1", workName: "請求書の登録" },
				]);
			if (requestUrl.endsWith("/api/manual-reading-statuses"))
				return Response.json({
					readingStatuses: [
						{
							manualId: "manual-1",
							currentVersionNumber: 3,
							viewerReadAt: null,
						},
					],
				});
			if (requestUrl.endsWith("/api/manuals/manual-1/reading-status"))
				return failedRequest === "/api/manuals/manual-1/reading-status"
					? Response.json({ message: "failed" }, { status: 500 })
					: Response.json({ currentVersionNumber: 3, viewerReadAt: null });
			if (requestUrl.endsWith("/api/manuals/manual-1/questions"))
				return method === "GET" &&
					failedRequest === "/api/manuals/manual-1/questions"
					? Response.json({ message: "failed" }, { status: 500 })
					: Response.json({ questions: [] });
			if (requestUrl.endsWith("/api/manuals/manual-1"))
				return Response.json(manualDetail);
			if (requestUrl.endsWith("/api/manuals/manual-1/video"))
				return new Response(null, { status: 404 });
			throw new Error(`unexpected request ${method} ${requestUrl}`);
		});

		render(<ManualPage selectedManualId="manual-1" skillMapEnabled />);
		await waitFor(() =>
			expect(requestedUrls).toEqual(
				expect.arrayContaining([
					"GET /api/manuals/manual-1/reading-status",
					"GET /api/manuals/manual-1/questions",
				]),
			),
		);

		if (failedRequest === null) expect(screen.queryByRole("alert")).toBeNull();
		else expect(screen.getByRole("alert")).toBeInTheDocument();
	});

	it("shows only the empty-state message and no list frame when the tenant has no manuals", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const requestUrl = input instanceof Request ? input.url : String(input);
			if (requestUrl.endsWith("/api/manuals")) return Response.json([]);
			if (requestUrl.endsWith("/api/manual-reading-statuses"))
				return Response.json({ readingStatuses: [] });
			throw new Error(`unexpected request ${requestUrl}`);
		});
		render(<ManualPage skillMapEnabled />);
		await waitFor(() =>
			expect(
				screen.getByText("マニュアルはまだありません"),
			).toBeInTheDocument(),
		);
		expect(
			screen.getByRole("heading", { level: 1, name: "マニュアル" }),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("navigation", { name: "マニュアル一覧" }),
		).toBeNull();
	});
});
