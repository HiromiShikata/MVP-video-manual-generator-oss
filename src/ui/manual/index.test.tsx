import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ManualPage } from "./index";

describe("ManualPage", () => {
	afterEach(() => vi.restoreAllMocks());

	it("uses the same heading size and weight as the other screens", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const requestUrl = input instanceof Request ? input.url : String(input);
			if (requestUrl.endsWith("/api/manuals")) return Response.json([]);
			throw new Error(`unexpected request ${requestUrl}`);
		});
		render(<ManualPage />);
		await waitFor(() =>
			expect(
				screen.getByRole("heading", { level: 1, name: "マニュアル" }),
			).toHaveClass("text-2xl", "font-semibold"),
		);
	});

	it("hides the manual list while a manual is open and returns to it from the breadcrumb", async () => {
		const onNavigateToList = vi.fn();
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const requestUrl = input instanceof Request ? input.url : String(input);
			if (requestUrl.endsWith("/api/manuals"))
				return Response.json(monthlyReportSummary);
			if (requestUrl.endsWith("/api/manuals/manual-1"))
				return Response.json(manualDetailBody(false));
			throw new Error(`unexpected request ${requestUrl}`);
		});
		render(
			<ManualPage
				selectedManualId="manual-1"
				onNavigateToList={onNavigateToList}
			/>,
		);
		await waitFor(() =>
			expect(
				screen.getByRole("heading", { name: "Monthly report" }),
			).toBeInTheDocument(),
		);
		expect(
			screen.queryByRole("navigation", { name: "マニュアル一覧" }),
		).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "マニュアル" }));
		expect(onNavigateToList).toHaveBeenCalledTimes(1);
	});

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
});
