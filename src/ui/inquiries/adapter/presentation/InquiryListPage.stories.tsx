import type { Meta, StoryObj } from "@storybook/react";
import { InquiryApiError } from "../../domain/inquiryApiError";
import { InquiryListPage } from "./InquiryListPage";
import { sampleInquiries } from "./inquirySamples";

const handlers = {
	onChangeInputText: () => undefined,
	onSubmit: () => undefined,
};

const meta = {
	title: "Inquiries/InquiryListPage",
	component: InquiryListPage,
	args: {
		inquiries: sampleInquiries,
		total: sampleInquiries.length,
		loading: false,
		loadError: null,
		inputText: "",
		submitting: false,
		submitError: null,
		...handlers,
	},
} satisfies Meta<typeof InquiryListPage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithInquiries: Story = {};
export const Empty: Story = {
	args: { inquiries: [], total: 0 },
};
export const Loading: Story = {
	args: { inquiries: [], total: 0, loading: true },
};
export const Submitting: Story = {
	args: { inputText: "架空の質問を入力中の状態です", submitting: true },
};
export const DailyLimitReached: Story = {
	args: {
		inputText: "架空の質問を入力中の状態です",
		submitError: new InquiryApiError(
			429,
			"AI の利用上限に達しました",
			"2027-01-01T00:00:00.000Z",
		),
	},
};
export const SubmitFailed: Story = {
	args: {
		inputText: "架空の質問を入力中の状態です",
		submitError: new Error(
			"通信に失敗しました。時間をおいてもう一度お試しください",
		),
	},
};
export const LoadFailed: Story = {
	args: {
		inquiries: [],
		total: 0,
		loadError: new Error(
			"通信に失敗しました。時間をおいてもう一度お試しください",
		),
	},
};
