import {
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ManualPage } from "./index";

const recordingDuration = vi.hoisted(() => ({ seconds: 150.05 }));
const readRecordingDurationMock = vi.hoisted(() =>
	vi.fn(async () => recordingDuration.seconds),
);

vi.mock("./renderManualEditedVideo", async (importOriginal) => {
	const actual =
		await importOriginal<typeof import("./renderManualEditedVideo")>();
	return {
		...actual,
		readRecordingDurationSeconds: readRecordingDurationMock,
	};
});

const detail = (
	voiceReuseAllowed: boolean,
	videoEditInstructions: Array<{
		manualId: string;
		manualVersionNumber: number;
		editAction: "cut";
		startOffsetSeconds: number;
		endOffsetSeconds: number;
		appliedAt: string | null;
	}> = [],
) => ({
	manualId: "manual-1",
	workId: "work-1",
	sourceRecordingIds: ["recording-1"],
	videoEditInstructions,
	versions: [
		{
			manualVersionNumber: 2,
			createdAt: "2026-12-24T00:00:00Z",
			artifactKinds: ["document", "video"] as ("document" | "video")[],
			feedbacks: [],
		},
	],
	document: {
		prerequisites: [],
		completionCriteria: "完了",
		steps: [],
	},
	voiceReuseAllowed,
	canChangeVoiceReuse: true,
});

const renderManual = (
	detailResponses: unknown[],
	selectedManualId = "manual-1",
) => {
	let detailRequestCount = 0;
	const fetchMock = vi
		.spyOn(globalThis, "fetch")
		.mockImplementation(async (input, init) => {
			const url = String(input);
			if (url === "/api/manuals")
				return Response.json([
					{ manualId: "manual-1", workId: "work-1", workName: "月次決算" },
				]);
			if (url === "/api/manuals/manual-1" && !init) {
				const response =
					detailResponses[
						Math.min(detailRequestCount, detailResponses.length - 1)
					];
				detailRequestCount += 1;
				return Response.json(response);
			}
			return Response.json({}, { status: 200 });
		});
	render(<ManualPage selectedManualId={selectedManualId} />);
	return fetchMock;
};

describe("manual page staging deviations", () => {
	afterEach(() => vi.restoreAllMocks());

	it("submits a five-second video edit when the recording is 150.05 seconds", async () => {
		recordingDuration.seconds = 150.05;
		const fetchMock = renderManual([detail(false)]);
		fireEvent.click(await screen.findByText("動画", { selector: "button" }));
		const editHeading = await screen.findByText("動画の編集", {
			selector: "h2",
		});
		const editor = within(editHeading.closest("section") as HTMLElement);
		await waitFor(() => expect(readRecordingDurationMock).toHaveBeenCalled());
		await waitFor(() =>
			expect(
				screen.queryByText("録画の長さを読み込めていません"),
			).not.toBeInTheDocument(),
		);

		const video = screen.getByLabelText("手順の動画");
		const startInput = editor.getByLabelText("開始");
		const endInput = editor.getByLabelText("終了");
		const deleteButton = editor.getByRole("button", { name: "削除" });
		const instructButton = editor.getByRole("button", { name: "指示する" });
		Object.defineProperty(video, "duration", {
			configurable: true,
			value: 150.05,
		});
		video.dispatchEvent(new Event("loadedmetadata"));
		video.dispatchEvent(new Event("durationchange"));
		fireEvent.change(startInput, {
			target: { value: "00:00" },
		});
		fireEvent.change(endInput, {
			target: { value: "00:05" },
		});
		fireEvent.click(deleteButton);
		fireEvent.click(instructButton);

		await waitFor(() =>
			expect(fetchMock).toHaveBeenCalledWith(
				"/api/manuals/manual-1/versions/2/video-edits",
				expect.objectContaining({ method: "POST" }),
			),
		);
		expect(
			screen.queryByText("録画の長さを読み込めていません"),
		).not.toBeInTheDocument();
	});

	it("accepts an edit range inside a recording that is longer than an edited version", async () => {
		recordingDuration.seconds = 300;
		const fetchMock = renderManual([
			detail(false, [
				{
					manualId: "manual-1",
					manualVersionNumber: 2,
					editAction: "cut",
					startOffsetSeconds: 100,
					endOffsetSeconds: 160,
					appliedAt: null,
				},
			]),
		]);
		fireEvent.click(await screen.findByRole("button", { name: "動画" }));
		await screen.findByRole("heading", { name: "動画の編集" });
		await waitFor(() => expect(readRecordingDurationMock).toHaveBeenCalled());
		await waitFor(() =>
			expect(
				screen.queryByText("録画の長さを読み込めていません"),
			).not.toBeInTheDocument(),
		);

		const video = screen.getByLabelText("手順の動画");
		Object.defineProperty(video, "duration", {
			configurable: true,
			value: 240,
		});
		video.dispatchEvent(new Event("loadedmetadata"));
		video.dispatchEvent(new Event("durationchange"));
		fireEvent.focus(screen.getByRole("textbox", { name: "開始" }));
		await new Promise((resolve) => setTimeout(resolve, 0));
		fireEvent.change(screen.getByRole("textbox", { name: "開始" }), {
			target: { value: "04:10" },
		});
		fireEvent.change(screen.getByRole("textbox", { name: "終了" }), {
			target: { value: "04:40" },
		});
		fireEvent.click(screen.getByRole("button", { name: "指示する" }));

		await waitFor(() =>
			expect(fetchMock).toHaveBeenCalledWith(
				"/api/manuals/manual-1/versions/2/video-edits",
				expect.objectContaining({ method: "POST" }),
			),
		);
		expect(screen.queryByText(/録画の長さ/)).not.toBeInTheDocument();
	});

	it("updates 本人の声 aria-pressed before a detail reload resolves", async () => {
		let detailRequestCount = 0;
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input, init) => {
				const url = String(input);
				if (url === "/api/manuals")
					return Response.json([
						{ manualId: "manual-1", workId: "work-1", workName: "月次決算" },
					]);
				if (url === "/api/manuals/manual-1" && !init) {
					detailRequestCount += 1;
					if (detailRequestCount === 1) return Response.json(detail(false));
					return new Promise<Response>(() => undefined);
				}
				if (url === "/api/manuals/manual-1/voice-reuse")
					return Response.json({ voiceReuseAllowed: true });
				return Response.json(detail(false));
			});
		render(<ManualPage />);
		await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/manuals"));
		await screen.findByRole("button", { name: "月次決算" });
		fireEvent.click(screen.getByRole("button", { name: "月次決算" }));
		await screen.findByRole("button", { name: "本人の声" });
		fireEvent.click(screen.getByRole("button", { name: "本人の声" }));
		await waitFor(() =>
			expect(fetchMock).toHaveBeenCalledWith(
				"/api/manuals/manual-1/voice-reuse",
				expect.objectContaining({ method: "PUT" }),
			),
		);
		expect(screen.getByRole("button", { name: "本人の声" })).toHaveAttribute(
			"aria-pressed",
			"true",
		);
	});
});
