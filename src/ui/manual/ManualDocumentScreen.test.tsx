import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ManualDocumentScreenProperties } from "./ManualDocumentScreen";
import { ManualDocumentScreen } from "./ManualDocumentScreen";

const properties = (): ManualDocumentScreenProperties => ({
	workName: "月次処理",
	versionNumber: 2,
	prerequisites: ["会計システムにログインする"],
	completionCriteria: "処理結果を確認する",
	steps: [
		{
			stepNumber: 1,
			instruction: "取引一覧を開く",
			sceneRecordingOffsetSeconds: 65,
			sceneImageUrl: null,
		},
		{
			stepNumber: 2,
			instruction: "対象月を選ぶ",
			sceneRecordingOffsetSeconds: 125,
			sceneImageUrl: null,
		},
	],
	feedbackDraftText: "",
	onFeedbackDraftTextChange: vi.fn(),
	onFeedbackSubmit: vi.fn(),
	videoEditDraft: {
		editAction: "cut",
		startOffsetSeconds: 65,
		endOffsetSeconds: 125,
	},
	recordingDurationSeconds: 600,
	onVideoEditDraftChange: vi.fn(),
	onVideoEditSubmit: vi.fn(),
	appliedVideoEdits: [],
	voiceReuseAllowed: false,
	canChangeVoiceReuse: true,
	onVoiceReuseChange: vi.fn(),
});

describe("ManualDocumentScreen", () => {
	afterEach(() => cleanup());
	it("renders numbered steps with recording times and feedback and video-edit areas", () => {
		render(<ManualDocumentScreen {...properties()} />);
		expect(screen.getByText("1")).toBeTruthy();
		expect(screen.getByText("2")).toBeTruthy();
		expect(screen.getByText("取引一覧を開く")).toBeTruthy();
		expect(screen.getByText("対象月を選ぶ")).toBeTruthy();
		expect(screen.getByText("01:05")).toBeTruthy();
		expect(screen.getByText("02:05")).toBeTruthy();
		expect(
			screen.getByRole("heading", { name: "フィードバック" }),
		).toBeTruthy();
		expect(screen.getByRole("heading", { name: "動画の編集" })).toBeTruthy();
	});

	it("does not render the prerequisites section when there are no prerequisites", () => {
		render(<ManualDocumentScreen {...properties()} prerequisites={[]} />);
		expect(screen.queryByRole("heading", { name: "前提" })).toBeNull();
		expect(screen.getByText("完了の条件")).toBeInTheDocument();
	});

	it("offers exactly cut and blackout video-edit actions", () => {
		render(<ManualDocumentScreen {...properties()} />);
		const videoEditSection = screen
			.getByRole("heading", { name: "動画の編集" })
			.closest("section");
		expect(videoEditSection).not.toBeNull();
		const videoEdit = within(videoEditSection as HTMLElement);
		expect(videoEdit.getAllByRole("button", { name: /^削除$/ })).toHaveLength(
			1,
		);
		expect(videoEdit.getAllByRole("button", { name: /^黒塗り$/ })).toHaveLength(
			1,
		);
		expect(
			videoEdit
				.getAllByRole("button")
				.filter((button) =>
					["削除", "黒塗り"].includes(button.textContent ?? ""),
				),
		).toHaveLength(2);
	});

	it("shows the version selector, document/video switch, and voice permission", () => {
		render(<ManualDocumentScreen {...properties()} />);
		expect(screen.getByRole("combobox", { name: /版/ })).toHaveValue("2");
		expect(screen.getByRole("button", { name: "動画" })).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "ドキュメント" }),
		).toBeInTheDocument();
		expect(screen.getByText("本人の声")).toBeInTheDocument();
	});

	it("renders a step heading as a heading element or inside a bold element", () => {
		render(
			<ManualDocumentScreen
				{...properties()}
				steps={[{ ...properties().steps[0], heading: "Save the file" }]}
			/>,
		);
		const headingText = screen.getByText("Save the file");
		const isHeadingLike =
			/^H[1-6]$/.test(headingText.tagName) ||
			headingText.closest(".font-bold") !== null;

		expect(isHeadingLike).toBe(true);
	});

	it("renders no heading element for a step with a null heading but still renders its instruction", () => {
		render(
			<ManualDocumentScreen
				{...properties()}
				steps={[{ ...properties().steps[0], heading: null }]}
			/>,
		);
		const instructionText = screen.getByText("取引一覧を開く");
		const stepItem = instructionText.closest("li");

		expect(stepItem).not.toBeNull();
		expect(
			within(stepItem as HTMLElement)
				.queryAllByRole("heading")
				.map((heading) => heading.textContent),
		).toEqual(["取引一覧を開く"]);
		expect(instructionText).toBeInTheDocument();
	});

	it("renders a step scene image when the step has an image URL", () => {
		render(
			<ManualDocumentScreen
				{...properties()}
				steps={[
					{ ...properties().steps[0], sceneImageUrl: "/scene/step-1.png" },
				]}
			/>,
		);
		expect(screen.getByRole("img", { name: "取引一覧を開く" })).toHaveAttribute(
			"src",
			"/scene/step-1.png",
		);
	});

	it("renders text without an image or image placeholder for an image-less step", () => {
		const { container } = render(
			<ManualDocumentScreen
				{...properties()}
				steps={[
					{
						...properties().steps[0],
						heading: "Save the file",
						sceneImageUrl: null,
					},
				]}
			/>,
		);

		expect(screen.getByText("Save the file")).toBeInTheDocument();
		expect(screen.getByText("取引一覧を開く")).toBeInTheDocument();
		expect(screen.queryByRole("img")).toBeNull();
		expect(container.querySelector(".h-40")).toBeNull();
	});

	it("reflects persisted voice permission and disables it for non-owners", () => {
		const onVoiceReuseChange = vi.fn();
		render(
			<ManualDocumentScreen
				{...properties()}
				voiceReuseAllowed={true}
				canChangeVoiceReuse={false}
				onVoiceReuseChange={onVoiceReuseChange}
			/>,
		);
		const voiceButton = screen.getByRole("button", { name: "本人の声" });
		expect(voiceButton).toHaveAttribute("aria-pressed", "true");
		expect(voiceButton).toBeDisabled();
		expect(onVoiceReuseChange).not.toHaveBeenCalled();
	});

	it("changes voice permission through the controlled button", () => {
		const onVoiceReuseChange = vi.fn();
		render(
			<ManualDocumentScreen
				{...properties()}
				voiceReuseAllowed={false}
				canChangeVoiceReuse={true}
				onVoiceReuseChange={onVoiceReuseChange}
			/>,
		);
		const voiceButton = screen.getByRole("button", { name: "本人の声" });
		expect(voiceButton).toHaveAttribute("aria-pressed", "false");
		voiceButton.click();
		expect(onVoiceReuseChange).toHaveBeenCalledWith(true);
	});
});
