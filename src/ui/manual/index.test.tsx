import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ManualPage } from "./index";

describe("ManualPage", () => {
	afterEach(() => vi.restoreAllMocks());

	it("shows the manual heading and an empty state when the tenant has no manuals", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const requestUrl = input instanceof Request ? input.url : String(input);
			if (requestUrl.endsWith("/api/manuals")) return Response.json([]);
			throw new Error(`unexpected request ${requestUrl}`);
		});
		render(<ManualPage />);
		await waitFor(() =>
			expect(
				screen.getByText("マニュアルはまだありません"),
			).toBeInTheDocument(),
		);
		expect(
			screen.getByRole("heading", { level: 1, name: "マニュアル" }),
		).toBeInTheDocument();
	});

	it("loads a tenant manual and displays its document and edited video", async () => {
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				const requestUrl = input instanceof Request ? input.url : String(input);
				if (requestUrl.endsWith("/api/manuals"))
					return Response.json([
						{
							manualId: "manual-1",
							workId: "work-1",
							workName: "Monthly report",
						},
					]);
				return Response.json({
					manualId: "manual-1",
					workId: "work-1",
					sourceRecordingIds: ["recording-1"],
					videoEditInstructions: [],
					versions: [
						{
							manualVersionNumber: 2,
							createdAt: "2026-12-24T00:00:00Z",
							artifactKinds: ["document", "video"],
							feedbacks: [],
						},
					],
					document: {
						prerequisites: [],
						completionCriteria: "Done",
						steps: [
							{
								stepNumber: 1,
								instruction: "Open the report",
								sceneRecordingOffsetSeconds: 10,
								sceneImageUrl: "/scene/report.png",
							},
						],
					},
				});
			});
		render(<ManualPage />);
		await waitFor(() =>
			expect(
				screen.getByRole("button", { name: "Monthly report" }),
			).toBeInTheDocument(),
		);
		fireEvent.click(screen.getByRole("button", { name: "Monthly report" }));
		await waitFor(() =>
			expect(
				screen.getByRole("heading", { name: "フィードバック" }),
			).toBeInTheDocument(),
		);
		expect(
			document.querySelector('video[aria-label="手順の動画"]'),
		).toHaveAttribute("src", "/api/manuals/manual-1/versions/2/video");
		expect(fetchMock).toHaveBeenCalledWith("/api/manuals/manual-1");
		expect(
			screen.getByRole("img", { name: "Open the report" }),
		).toHaveAttribute("src", "/scene/report.png");
		fireEvent.click(screen.getByRole("button", { name: "本人の声" }));
		await waitFor(() =>
			expect(fetchMock).toHaveBeenCalledWith(
				"/api/manuals/manual-1/voice-reuse",
				expect.objectContaining({ method: "PUT" }),
			),
		);
		expect(fetchMock).toHaveBeenCalledWith(
			"/api/manuals/manual-1/voice-reuse",
			expect.objectContaining({
				body: JSON.stringify({ voiceReuseAllowed: true }),
			}),
		);
		await waitFor(() =>
			expect(
				fetchMock.mock.calls.filter(([input]) =>
					String(input).endsWith("/api/manuals/manual-1"),
				),
			).toHaveLength(2),
		);
	});

	const monthlyReportSummary = [
		{
			manualId: "manual-1",
			workId: "work-1",
			workName: "Monthly report",
		},
	];

	const manualDetailBody = (voiceReuseAllowed: boolean) => ({
		manualId: "manual-1",
		workId: "work-1",
		voiceReuseAllowed,
		canChangeVoiceReuse: true,
		sourceRecordingIds: ["recording-1"],
		videoEditInstructions: [],
		versions: [
			{
				manualVersionNumber: 2,
				createdAt: "2026-12-24T00:00:00Z",
				artifactKinds: ["document", "video"],
				feedbacks: [],
			},
		],
		document: {
			prerequisites: [],
			completionCriteria: "Done",
			steps: [
				{
					stepNumber: 1,
					instruction: "Open the report",
					sceneRecordingOffsetSeconds: 10,
					sceneImageUrl: "/scene/report.png",
				},
			],
		},
	});

	it("shows the manual heading and no error while the detail request is pending", async () => {
		let resolveDetail: (response: Response) => void = () => undefined;
		const detailResponse = new Promise<Response>((resolve) => {
			resolveDetail = resolve;
		});
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const requestUrl = input instanceof Request ? input.url : String(input);
			if (requestUrl.endsWith("/api/manuals"))
				return Response.json(monthlyReportSummary);
			if (requestUrl.endsWith("/api/manuals/manual-1")) return detailResponse;
			throw new Error(`unexpected request ${requestUrl}`);
		});
		render(<ManualPage />);
		await waitFor(() =>
			expect(
				screen.getByRole("button", { name: "Monthly report" }),
			).toBeInTheDocument(),
		);
		fireEvent.click(screen.getByRole("button", { name: "Monthly report" }));
		await waitFor(() =>
			expect(
				screen.getByRole("heading", { name: "Monthly report" }),
			).toBeInTheDocument(),
		);
		expect(screen.queryByRole("alert")).toBeNull();
		resolveDetail(Response.json(manualDetailBody(false)));
		await waitFor(() =>
			expect(
				screen.getByRole("heading", { name: "フィードバック" }),
			).toBeInTheDocument(),
		);
		expect(
			screen.getByRole("img", { name: "Open the report" }),
		).toHaveAttribute("src", "/scene/report.png");
	});

	it("opens a manual without any recording as a document without video parts", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const requestUrl = input instanceof Request ? input.url : String(input);
			if (requestUrl.endsWith("/api/manuals"))
				return Response.json([
					{ manualId: "manual-1", workId: "work-1", workName: "Closing" },
				]);
			return Response.json({
				manualId: "manual-1",
				workId: "work-1",
				sourceRecordingIds: [],
				videoEditInstructions: [],
				versions: [
					{
						manualVersionNumber: 1,
						createdAt: "2026-12-24T00:00:00Z",
						artifactKinds: ["document"],
						feedbacks: [],
					},
				],
				document: {
					prerequisites: [],
					completionCriteria: "Done",
					steps: [
						{
							stepNumber: 1,
							heading: "Check the number",
							instruction: "Open the order and read the number",
							sceneRecordingId: null,
							sceneRecordingOffsetSeconds: null,
						},
					],
				},
			});
		});
		render(<ManualPage />);
		fireEvent.click(await screen.findByRole("button", { name: "Closing" }));
		await waitFor(() =>
			expect(
				screen.getByRole("heading", { name: "Check the number" }),
			).toBeInTheDocument(),
		);
		expect(
			screen.getByText("Open the order and read the number"),
		).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "動画" })).toBeNull();
		expect(screen.queryByText("動画なし")).toBeNull();
		expect(
			screen.queryByRole("button", { name: "編集した動画を作る" }),
		).toBeNull();
	});
});
