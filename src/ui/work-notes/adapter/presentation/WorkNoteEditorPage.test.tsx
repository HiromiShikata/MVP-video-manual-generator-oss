import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WORK_NOTE_TEXT_MAX_LENGTH } from "../../domain/workNotePayload";
import { WorkNoteApiError } from "../repository/workNoteApiClient";
import {
	WorkNoteEditorPage,
	type WorkNoteEditorPageProperties,
} from "./WorkNoteEditorPage";
import { sampleWorks } from "./workNoteSamples";

const baseProps = (): WorkNoteEditorPageProperties => ({
	works: sampleWorks,
	targetMode: "existing",
	selectedWorkId: "work-sample-invoice",
	newWorkName: "",
	noteText: "金額の欄を先に見ると、差し戻しが減る。",
	voiceRecording: false,
	voiceTranscribing: false,
	voiceError: null,
	saving: false,
	saveError: null,
	canSave: true,
	onChangeTargetMode: vi.fn(),
	onChangeSelectedWorkId: vi.fn(),
	onChangeNewWorkName: vi.fn(),
	onChangeNoteText: vi.fn(),
	onStartVoiceRecording: vi.fn(),
	onStopVoiceRecording: vi.fn(),
	onSave: vi.fn(),
	onCancel: vi.fn(),
});

describe("WorkNoteEditorPage", () => {
	it.each([
		{
			name: "enables save when a work and text are set",
			canSave: true,
			disabled: false,
		},
		{
			name: "disables save when the text is empty",
			canSave: false,
			disabled: true,
		},
	])("$name", ({ canSave, disabled }) => {
		render(<WorkNoteEditorPage {...baseProps()} canSave={canSave} />);
		const save = screen.getByRole("button", { name: "保存" });
		expect(save.hasAttribute("disabled")).toBe(disabled);
	});

	it("calls onSave when the save button is pressed", () => {
		const props = baseProps();
		render(<WorkNoteEditorPage {...props} />);
		fireEvent.click(screen.getByRole("button", { name: "保存" }));
		expect(props.onSave).toHaveBeenCalledTimes(1);
	});

	it("shows a stop button while recording and calls onStopVoiceRecording", () => {
		const props = baseProps();
		render(<WorkNoteEditorPage {...props} voiceRecording={true} />);
		fireEvent.click(screen.getByRole("button", { name: "録音を止める" }));
		expect(props.onStopVoiceRecording).toHaveBeenCalledTimes(1);
	});

	it("disables save and shows the limit when the text is over 10,000 characters", () => {
		const props = baseProps();
		render(
			<WorkNoteEditorPage
				{...props}
				noteText={"あ".repeat(WORK_NOTE_TEXT_MAX_LENGTH + 1)}
			/>,
		);
		expect(
			screen.getByRole("button", { name: "保存" }).hasAttribute("disabled"),
		).toBe(true);
		expect(screen.getByRole("alert").textContent).toBe(
			"メモは 10,000 文字以内で書いてください",
		);
	});

	it("shows the character count of the text", () => {
		render(<WorkNoteEditorPage {...baseProps()} noteText="あいう" />);
		expect(screen.getByText("3 / 10,000 文字")).toBeTruthy();
	});

	it("keeps the typed text when saving fails with the daily limit", () => {
		const props = baseProps();
		render(
			<WorkNoteEditorPage
				{...props}
				saveError={
					new WorkNoteApiError(
						429,
						"AI の利用上限に達しました",
						"2027-01-01T00:00:00.000Z",
					)
				}
			/>,
		);
		expect((screen.getByLabelText("メモ") as HTMLTextAreaElement).value).toBe(
			props.noteText,
		);
		expect(screen.getByRole("alert").textContent).toContain(
			"AI の利用上限に達しました。",
		);
	});

	it("shows the transcribing status while the voice is turned into text", () => {
		render(<WorkNoteEditorPage {...baseProps()} voiceTranscribing={true} />);
		expect(screen.getByRole("status").textContent).toBe("文字に起こしています");
	});

	it("disables voice input but keeps text input after the daily limit", () => {
		render(
			<WorkNoteEditorPage
				{...baseProps()}
				voiceError={
					new WorkNoteApiError(
						429,
						"AI の利用上限に達しました",
						"2027-01-02T00:00:00.000Z",
					)
				}
			/>,
		);
		expect(
			screen
				.getByRole("button", { name: "音声で書く" })
				.hasAttribute("disabled"),
		).toBe(true);
		expect(screen.getByRole("textbox").hasAttribute("disabled")).toBe(false);
		expect(screen.getByRole("alert").textContent).toContain("以降に使えます");
	});
});
