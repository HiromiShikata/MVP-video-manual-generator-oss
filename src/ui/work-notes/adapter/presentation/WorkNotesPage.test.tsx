import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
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
		const button = screen.getByRole("button", { name: "手順書を作る" });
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
});
