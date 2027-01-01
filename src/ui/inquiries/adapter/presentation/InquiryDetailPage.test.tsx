import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
	InquiryDetailPage,
	type InquiryDetailPageProperties,
} from "./InquiryDetailPage";
import {
	sampleAiReplyDraft,
	sampleApprovedReplyDraft,
	sampleInquiryDetail,
} from "./inquirySamples";

const baseProps: InquiryDetailPageProperties = {
	inquiry: sampleInquiryDetail.inquiry,
	replyDrafts: [sampleAiReplyDraft],
	loading: false,
	loadError: null,
	canApprove: true,
	approvingDraftId: null,
	approveError: null,
	personReplyText: "",
	personReplySaving: false,
	personReplyError: null,
	onChangePersonReplyText: () => undefined,
	onApprove: () => undefined,
	onSavePersonReply: () => undefined,
	draftFailure: null,
};

describe("InquiryDetailPage", () => {
	it("shows the question, its status, and the cited manual step with a link", () => {
		render(<InquiryDetailPage {...baseProps} />);
		expect(screen.getByRole("heading", { name: "問い合わせ" })).toBeTruthy();
		expect(
			screen.getByText(sampleInquiryDetail.inquiry.inquiryText),
		).toBeTruthy();
		const link = screen
			.getByText("架空の請求書の確認 版2 手順3 金額の欄を照合する")
			.closest("a");
		expect(link?.getAttribute("href")).toBe("/manuals/manual-sample-invoice");
	});

	it("shows the name of the person who asked the question", () => {
		render(<InquiryDetailPage {...baseProps} />);
		expect(screen.getByText("架空 利用者 A")).toBeTruthy();
	});

	it("shows the name of the person who approved the reply", () => {
		render(
			<InquiryDetailPage
				{...baseProps}
				replyDrafts={[sampleApprovedReplyDraft]}
				canApprove={false}
			/>,
		);
		expect(screen.getByText("承認済み（架空 承認者）")).toBeTruthy();
	});

	it("shows the person confirmation message and a reply form when no evidence exists", () => {
		render(
			<InquiryDetailPage
				{...baseProps}
				inquiry={{ ...sampleInquiryDetail.inquiry, status: "needsPersonReply" }}
				replyDrafts={[]}
			/>,
		);
		expect(screen.getAllByText("担当者の確認が必要").length).toBeGreaterThan(0);
		expect(screen.getByRole("textbox", { name: "担当者の回答" })).toBeTruthy();
	});

	it("shows the saved inquiry draft failure alert without the missing-manual sentence", () => {
		render(
			<InquiryDetailPage
				{...baseProps}
				inquiry={{ ...sampleInquiryDetail.inquiry, status: "needsPersonReply" }}
				replyDrafts={[]}
				draftFailure={{
					kind: "dailyLimitReached",
					availableAt: "2027-01-01T00:00:00.000Z",
				}}
			/>,
		);
		const alert = screen.getByRole("alert");
		expect(alert.textContent).toContain(
			"問い合わせは保存しました。回答案は作れませんでした。",
		);
		expect(alert.textContent).toContain(
			"AI の利用上限に達しました。2027-01-01 00:00 以降に使えます",
		);
		expect(screen.queryByText(/根拠のマニュアルがないため/)).toBeNull();
	});

	it("calls onApprove with the draft id when an approver presses the approve button", () => {
		const onApprove = vi.fn();
		render(<InquiryDetailPage {...baseProps} onApprove={onApprove} />);
		fireEvent.click(screen.getByRole("button", { name: "承認する" }));
		expect(onApprove).toHaveBeenCalledWith(
			sampleAiReplyDraft.inquiryReplyDraftId,
		);
	});

	it("hides the approve button and states the missing permission for a viewer without it", () => {
		render(<InquiryDetailPage {...baseProps} canApprove={false} />);
		expect(screen.queryByRole("button", { name: "承認する" })).toBeNull();
		expect(screen.getByText("承認する権限がありません")).toBeTruthy();
	});

	it("shows the approver of an approved draft", () => {
		render(
			<InquiryDetailPage
				{...baseProps}
				inquiry={{ ...sampleInquiryDetail.inquiry, status: "replyApproved" }}
				replyDrafts={[sampleApprovedReplyDraft]}
			/>,
		);
		expect(screen.getByText("承認済み（架空 承認者）")).toBeTruthy();
		expect(screen.queryByRole("button", { name: "承認する" })).toBeNull();
	});

	it("calls onSavePersonReply when the person reply is saved", () => {
		const onSavePersonReply = vi.fn();
		render(
			<InquiryDetailPage
				{...baseProps}
				personReplyText="架空の回答"
				onSavePersonReply={onSavePersonReply}
			/>,
		);
		fireEvent.click(screen.getByRole("button", { name: "回答を保存する" }));
		expect(onSavePersonReply).toHaveBeenCalledTimes(1);
	});

	it("shows a load failure as an alert", () => {
		render(
			<InquiryDetailPage
				{...baseProps}
				inquiry={null}
				replyDrafts={[]}
				loadError={new Error("この問い合わせを表示する権限がありません")}
			/>,
		);
		expect(screen.getByRole("alert").textContent).toBe(
			"この問い合わせを表示する権限がありません",
		);
	});
});
