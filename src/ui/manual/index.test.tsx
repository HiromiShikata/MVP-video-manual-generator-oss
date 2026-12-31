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

	it.each([
		{ name: "disabled", stepScenesEnabled: false, headingVisible: false },
		{ name: "enabled", stepScenesEnabled: true, headingVisible: true },
	])(
		"passes the step heading to the screen only when step scenes are $name",
		async ({ stepScenesEnabled, headingVisible }) => {
			vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
				const requestUrl = input instanceof Request ? input.url : String(input);
				if (requestUrl.endsWith("/api/manuals"))
					return Response.json(monthlyReportSummary);
				return Response.json({
					...manualDetailBody(false),
					document: {
						...manualDetailBody(false).document,
						steps: [
							{
								stepNumber: 1,
								heading: "Save the file",
								instruction: "Open the report",
								sceneRecordingOffsetSeconds: 10,
								sceneImageUrl: "/scene/report.png",
							},
						],
					},
				});
			});

			render(
				<ManualPage
					selectedManualId="manual-1"
					stepScenesEnabled={stepScenesEnabled}
				/>,
			);
			await waitFor(() =>
				expect(screen.getByText("Open the report")).toBeInTheDocument(),
			);
			if (headingVisible) {
				expect(
					screen.getByRole("heading", { level: 3, name: "Save the file" }),
				).toBeInTheDocument();
			} else {
				expect(screen.queryByText("Save the file")).toBeNull();
				expect(
					screen.getByRole("heading", { level: 3, name: "Open the report" }),
				).toBeInTheDocument();
			}
		},
	);

	it.each([
		{
			reason: "stepSharingFrame",
			message:
				"離れた手順が同じ画面の画像を指したため、手順書を作れませんでした。もう一度作成してください。",
		},
		{
			reason: "stepWithoutFrame",
			message:
				"どの手順にも画面の画像を選べなかったため、手順書を作れませんでした。もう一度作成してください。",
		},
		{
			reason: "stepOutsideOccurrence",
			message:
				"手順が作業の時間の範囲外を指したため、手順書を作れませんでした。もう一度作成してください。",
		},
	])(
		"shows the manual generation reason for $reason and keeps creation available",
		async ({ reason, message }) => {
			const fetchMock = vi
				.spyOn(globalThis, "fetch")
				.mockImplementation(async (input, init) => {
					const requestUrl =
						input instanceof Request ? input.url : String(input);
					if (requestUrl.endsWith("/api/manuals"))
						return Response.json(monthlyReportSummary);
					if (requestUrl.endsWith("/feedbacks") && init?.method === "POST")
						return Response.json({ error: reason }, { status: 422 });
					return Response.json({
						...manualDetailBody(false),
						sourceRecordingIds: [],
					});
				});

			render(<ManualPage selectedManualId="manual-1" />);
			await waitFor(() =>
				expect(screen.getByLabelText("フィードバック")).toBeInTheDocument(),
			);
			fireEvent.change(screen.getByLabelText("フィードバック"), {
				target: { value: "修正してください" },
			});
			fireEvent.click(screen.getByRole("button", { name: "送信" }));
			await waitFor(() =>
				expect(screen.getByRole("alert")).toHaveTextContent(message),
			);
			const createButton = screen.getByRole("button", { name: "送信" });
			expect(createButton).not.toBeDisabled();
			fireEvent.click(createButton);
			await waitFor(() =>
				expect(
					fetchMock.mock.calls.filter(
						([input, init]) =>
							String(input).endsWith("/feedbacks") && init?.method === "POST",
					),
				).toHaveLength(2),
			);
		},
	);
});
