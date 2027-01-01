import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { manualDraftFormOf } from "../../domain/manualDraftForm";
import {
	ManualDraftPage,
	type ManualDraftPageProperties,
} from "./ManualDraftPage";
import {
	sampleManualDraft,
	sampleManualDraftWithoutPrerequisites,
	samplePublishedManualDraft,
} from "./manualDraftSamples";

const readyProps = (
	overrides: Partial<ManualDraftPageProperties> = {},
): ManualDraftPageProperties => ({
	status: "ready",
	failureMessage: null,
	draft: sampleManualDraft,
	form: manualDraftFormOf(sampleManualDraft),
	dirty: false,
	problems: [],
	saving: false,
	saved: false,
	publishing: false,
	actionError: null,
	publishDialogOpen: false,
	workListHref: "/work-notes?workId=work-sample-invoice",
	onChangePrerequisitesText: () => undefined,
	onChangeStepTitle: () => undefined,
	onChangeStepBody: () => undefined,
	onChangeCompletionCriteriaText: () => undefined,
	onSave: () => undefined,
	onOpenPublishDialog: () => undefined,
	onClosePublishDialog: () => undefined,
	onConfirmPublish: () => undefined,
	...overrides,
});

describe("ManualDraftPage", () => {
	it("shows the loading text while the draft is read", () => {
		render(
			<ManualDraftPage
				{...readyProps({ status: "loading", draft: null, form: null })}
			/>,
		);
		expect(screen.getByText("読み込み中")).toBeTruthy();
	});

	it("shows the heading and a way back when the draft is not found", () => {
		render(
			<ManualDraftPage
				{...readyProps({ status: "notFound", draft: null, form: null })}
			/>,
		);
		expect(
			screen.getByRole("heading", { name: "マニュアルの案が見つかりません" }),
		).toBeTruthy();
		expect(
			screen.getByRole("link", { name: "業務メモに戻る" }).getAttribute("href"),
		).toBe("/work-notes?workId=work-sample-invoice");
	});

	it("shows a failure message when the draft cannot be read", () => {
		render(
			<ManualDraftPage
				{...readyProps({
					status: "failed",
					failureMessage:
						"通信に失敗しました。時間をおいてもう一度お試しください",
					draft: null,
					form: null,
				})}
			/>,
		);
		expect(screen.getByRole("alert").textContent).toBe(
			"通信に失敗しました。時間をおいてもう一度お試しください",
		);
	});

	it("says there are no prerequisites when the notes name none", () => {
		render(
			<ManualDraftPage
				{...readyProps({
					draft: sampleManualDraftWithoutPrerequisites,
					form: manualDraftFormOf(sampleManualDraftWithoutPrerequisites),
				})}
			/>,
		);
		expect(screen.getByText("メモに前提の記載がありません")).toBeTruthy();
	});

	it("shows each step with the notes that ground it", () => {
		render(<ManualDraftPage {...readyProps()} />);
		const stepTwo = screen.getByRole("region", { name: "手順 2" });
		expect(
			within(stepTwo).getByText("照合は旧い台帳ではなく最新の台帳で行う。"),
		).toBeTruthy();
		expect(within(stepTwo).getByText("架空 利用者 B")).toBeTruthy();
	});

	it("calls the title handler with the step index", () => {
		const onChangeStepTitle = vi.fn();
		render(<ManualDraftPage {...readyProps({ onChangeStepTitle })} />);
		fireEvent.change(screen.getByLabelText("手順 2 の見出し"), {
			target: { value: "架空の見出し" },
		});
		expect(onChangeStepTitle).toHaveBeenCalledWith(1, "架空の見出し");
	});

	it("keeps save disabled until the form is changed and valid", () => {
		const { rerender } = render(<ManualDraftPage {...readyProps()} />);
		expect(
			screen.getByRole("button", { name: "保存" }).hasAttribute("disabled"),
		).toBe(true);
		rerender(<ManualDraftPage {...readyProps({ dirty: true })} />);
		expect(
			screen.getByRole("button", { name: "保存" }).hasAttribute("disabled"),
		).toBe(false);
	});

	it("names the problem and disables save when a step title is blank", () => {
		render(
			<ManualDraftPage
				{...readyProps({
					dirty: true,
					problems: [{ code: "stepTitleEmpty", stepIndex: 0 }],
				})}
			/>,
		);
		expect(screen.getByRole("alert").textContent).toContain("手順 1 の見出し");
		expect(
			screen.getByRole("button", { name: "保存" }).hasAttribute("disabled"),
		).toBe(true);
	});

	it("disables publish while there are unsaved changes", () => {
		render(<ManualDraftPage {...readyProps({ dirty: true })} />);
		expect(
			screen.getByRole("button", { name: "公開" }).hasAttribute("disabled"),
		).toBe(true);
	});

	it("asks for confirmation before publishing and publishes on confirm", () => {
		const onOpenPublishDialog = vi.fn();
		const { rerender } = render(
			<ManualDraftPage {...readyProps({ onOpenPublishDialog })} />,
		);
		fireEvent.click(screen.getByRole("button", { name: "公開" }));
		expect(onOpenPublishDialog).toHaveBeenCalledTimes(1);
		const onConfirmPublish = vi.fn();
		rerender(
			<ManualDraftPage
				{...readyProps({ publishDialogOpen: true, onConfirmPublish })}
			/>,
		);
		fireEvent.click(screen.getByRole("button", { name: "公開する" }));
		expect(onConfirmPublish).toHaveBeenCalledTimes(1);
	});

	it("shows a published draft as read-only without save or publish", () => {
		render(
			<ManualDraftPage
				{...readyProps({
					draft: samplePublishedManualDraft,
					form: manualDraftFormOf(samplePublishedManualDraft),
				})}
			/>,
		);
		expect(screen.getByText("公開済み")).toBeTruthy();
		expect(screen.queryByRole("button", { name: "保存" })).toBeNull();
		expect(screen.queryByRole("button", { name: "公開" })).toBeNull();
		expect(
			screen.getByLabelText("手順 1 の見出し").hasAttribute("readonly"),
		).toBe(true);
	});

	it("shows the daily limit with the next available time in device time", () => {
		render(
			<ManualDraftPage
				{...readyProps({
					actionError: {
						message: "AI の利用上限に達しました",
						availableAt: "2027-01-01T15:00:00.000Z",
					},
				})}
			/>,
		);
		const alert = screen.getByRole("alert");
		expect(alert.textContent).toContain(
			"AI の利用上限に達しました。2027-01-01 15:00 以降に使えます",
		);
	});

	it("formats note and draft timestamps as local YYYY-MM-DD HH:mm", () => {
		render(<ManualDraftPage {...readyProps()} />);
		const note = screen
			.getByText("金額の欄を先に見ると、差し戻しが減る。")
			.closest("li");
		if (note === null) throw new Error("note is missing");
		expect(within(note).getByText("2027-01-01 01:00")).toBeTruthy();
		expect(screen.getByText("作成").parentElement?.textContent).toContain(
			"2027-01-01 02:00",
		);
	});

	it("announces a successful save", () => {
		render(<ManualDraftPage {...readyProps({ saved: true })} />);
		expect(screen.getByRole("status").textContent).toBe("保存しました");
	});
});
