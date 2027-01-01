import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { InquiryApiError } from "../../domain/inquiryApiError";
import {
	InquiryListPage,
	type InquiryListPageProperties,
} from "./InquiryListPage";
import { sampleInquiries } from "./inquirySamples";

const baseProps: InquiryListPageProperties = {
	inquiries: sampleInquiries,
	total: sampleInquiries.length,
	loading: false,
	loadError: null,
	inputText: "",
	submitting: false,
	submitError: null,
	onChangeInputText: () => undefined,
	onSubmit: () => undefined,
};

describe("InquiryListPage", () => {
	it("shows the heading and the input as the next action when no inquiry exists", () => {
		render(<InquiryListPage {...baseProps} inquiries={[]} total={0} />);
		expect(screen.getByRole("heading", { name: "問い合わせ" })).toBeTruthy();
		expect(screen.getByText("問い合わせはまだありません")).toBeTruthy();
		expect(
			screen.getByRole("textbox", { name: "問い合わせ内容" }),
		).toBeTruthy();
	});

	it.each([
		{ status: "aiDraftCreated", label: "回答案あり" },
		{ status: "needsPersonReply", label: "担当者の確認が必要" },
		{ status: "replyApproved", label: "回答済み" },
	])("shows the $status inquiry with the label $label", ({ status, label }) => {
		const inquiry = sampleInquiries.find((item) => item.status === status);
		expect(inquiry).toBeDefined();
		render(
			<InquiryListPage
				{...baseProps}
				inquiries={[inquiry ?? sampleInquiries[0]]}
			/>,
		);
		expect(screen.getAllByText(label).length).toBeGreaterThan(0);
	});

	it("disables the submit button while the input is blank", () => {
		render(<InquiryListPage {...baseProps} inputText="   " />);
		const button = screen.getByRole("button", { name: "問い合わせる" });
		expect(button.hasAttribute("disabled")).toBe(true);
	});

	it("disables the submit button when the input is over the limit", () => {
		render(<InquiryListPage {...baseProps} inputText={"あ".repeat(2001)} />);
		const button = screen.getByRole("button", { name: "問い合わせる" });
		expect(button.hasAttribute("disabled")).toBe(true);
		expect(screen.getByText("2001 / 2000 文字")).toBeTruthy();
	});

	it("keeps the typed text as given by its props", () => {
		render(<InquiryListPage {...baseProps} inputText="架空の質問" />);
		const input = screen.getByRole("textbox", { name: "問い合わせ内容" });
		expect((input as HTMLTextAreaElement).value).toBe("架空の質問");
	});

	it("calls onSubmit when the submit button is pressed", () => {
		const onSubmit = vi.fn();
		render(
			<InquiryListPage
				{...baseProps}
				inputText="架空の質問"
				onSubmit={onSubmit}
			/>,
		);
		fireEvent.click(screen.getByRole("button", { name: "問い合わせる" }));
		expect(onSubmit).toHaveBeenCalledTimes(1);
	});

	it("shows the next available time of the daily limit", () => {
		const error = new InquiryApiError(
			429,
			"AI の利用上限に達しました",
			"2027-01-01T00:00:00.000Z",
		);
		render(
			<InquiryListPage
				{...baseProps}
				inputText="架空の質問"
				submitError={error}
			/>,
		);
		const alert = screen.getByRole("alert");
		expect(alert.textContent).toContain("AI の利用上限に達しました");
		expect(alert.textContent).toContain("以降に使えます");
	});

	it("shows a load failure as an alert", () => {
		render(
			<InquiryListPage
				{...baseProps}
				inquiries={[]}
				total={0}
				loadError={
					new Error("通信に失敗しました。時間をおいてもう一度お試しください")
				}
			/>,
		);
		expect(screen.getByRole("alert").textContent).toBe(
			"通信に失敗しました。時間をおいてもう一度お試しください",
		);
	});
});
