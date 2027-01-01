import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { formatUtcDateTime } from "../../../work-sharing-inbox/adapter/presentation/format";
import { WorkNoteApiError } from "../../domain/workNoteApiError";
import { WorkNotesPage, type WorkNotesPageProperties } from "./WorkNotesPage";
import { sampleNotes, sampleWorks } from "./workNoteSamples";

const baseProps: WorkNotesPageProperties = {
	works: sampleWorks,
	worksLoading: false,
	worksError: null,
	selectedWorkId: "work-sample-invoice",
	notes: sampleNotes,
	notesLoading: false,
	notesError: null,
	manualDraftCreating: false,
	manualDraftError: null,
	onSelectWork: () => undefined,
	onWriteNote: () => undefined,
	onCreateManualDraft: () => undefined,
};

describe("WorkNotesPage", () => {
	it.each([
		{
			name: "enables the manual draft button on a work with notes",
			selectedWorkId: "work-sample-invoice",
			expectedDisabled: false,
		},
		{
			name: "disables the manual draft button on a work without notes",
			selectedWorkId: "work-sample-shipment",
			expectedDisabled: true,
		},
	])("$name", ({ selectedWorkId, expectedDisabled }) => {
		render(<WorkNotesPage {...baseProps} selectedWorkId={selectedWorkId} />);
		const button = screen.getByRole("button", { name: "マニュアルを作る" });
		expect(button.hasAttribute("disabled")).toBe(expectedDisabled);
	});

	it("calls onWriteNote when the write button is pressed", () => {
		const onWriteNote = vi.fn();
		render(<WorkNotesPage {...baseProps} onWriteNote={onWriteNote} />);
		fireEvent.click(screen.getByRole("button", { name: "メモを書く" }));
		expect(onWriteNote).toHaveBeenCalledTimes(1);
	});

	it("shows the heading and the next action when no work exists", () => {
		render(
			<WorkNotesPage
				{...baseProps}
				works={[]}
				selectedWorkId={null}
				notes={[]}
			/>,
		);
		expect(screen.getByRole("heading", { name: "業務メモ" })).toBeTruthy();
		expect(screen.getByText("業務メモはまだありません")).toBeTruthy();
	});

	it("shows the manual draft error as an alert", () => {
		render(
			<WorkNotesPage
				{...baseProps}
				manualDraftError={new Error("AI の利用上限に達しました")}
			/>,
		);
		expect(screen.getByRole("alert").textContent).toBe(
			"AI の利用上限に達しました",
		);
	});
	it("shows that the AI is creating the draft and disables the button", () => {
		render(<WorkNotesPage {...baseProps} manualDraftCreating={true} />);
		const button = screen.getByRole("button", { name: "作成中" });
		expect(button.hasAttribute("disabled")).toBe(true);
		expect(screen.getByRole("status").textContent).toBe(
			"AI がマニュアルの案を作っています。数十秒かかります",
		);
	});

	it("shows the next available time when the daily limit is reached", () => {
		render(
			<WorkNotesPage
				{...baseProps}
				manualDraftError={
					new WorkNoteApiError(
						429,
						"AI の利用上限に達しました",
						"2027-01-01T15:00:00.000Z",
					)
				}
			/>,
		);
		const alert = screen.getByRole("alert").textContent ?? "";
		expect(
			alert.startsWith(
				`AI の利用上限に達しました。${formatUtcDateTime("2027-01-01T15:00:00.000Z", "device")}`,
			),
		).toBe(true);
		expect(alert.endsWith("以降に使えます")).toBe(true);
	});

	it("shows a failure message when the AI cannot create the draft", () => {
		render(
			<WorkNotesPage
				{...baseProps}
				manualDraftError={
					new WorkNoteApiError(
						502,
						"AI が結果を作れませんでした。メモを直すか、時間をおいてもう一度お試しください",
					)
				}
			/>,
		);
		expect(screen.getByRole("alert").textContent).toBe(
			"AI が結果を作れませんでした。メモを直すか、時間をおいてもう一度お試しください",
		);
	});

	it("prompts to choose a work when no work is selected", () => {
		render(<WorkNotesPage {...baseProps} selectedWorkId={null} notes={[]} />);
		expect(screen.getByText("業務を選ぶとメモが表示されます")).toBeTruthy();
	});

	it("names the next step on a work without notes", () => {
		render(
			<WorkNotesPage
				{...baseProps}
				selectedWorkId="work-sample-shipment"
				notes={[]}
			/>,
		);
		expect(screen.getByText("メモを書くとマニュアルを作れます")).toBeTruthy();
	});
});
