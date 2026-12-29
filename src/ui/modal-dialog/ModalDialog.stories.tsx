import type { Meta, StoryObj } from "@storybook/react";
import { ModalDialog } from "./ModalDialog";

const meta: Meta<typeof ModalDialog> = {
	title: "Modal/ModalDialog",
	component: ModalDialog,
	parameters: { layout: "fullscreen" },
};

export default meta;

type Story = StoryObj<typeof ModalDialog>;

export const Open: Story = {
	args: {
		open: true,
		title: "ユーザーを編集",
		subtitle: "alice@example.com",
		onClose: () => undefined,
		children: <p className="text-sm text-neutral-700">本文</p>,
		footer: (
			<>
				<button type="button" className="rounded border px-3 py-2 text-sm">
					キャンセル
				</button>
				<button
					type="button"
					className="rounded bg-neutral-800 px-3 py-2 text-sm text-white"
				>
					保存
				</button>
			</>
		),
	},
};

export const Closed: Story = {
	args: {
		open: false,
		title: "ユーザーを編集",
		onClose: () => undefined,
		children: null,
	},
};
