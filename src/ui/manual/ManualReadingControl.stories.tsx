import type { Meta, StoryObj } from "@storybook/react";
import { ManualReadingControl } from "./ManualReadingControl";

const meta = {
	title: "Manual/ManualReadingControl",
	component: ManualReadingControl,
	args: { onMarkRead: () => undefined },
} satisfies Meta<typeof ManualReadingControl>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Unread: Story = { args: { readAt: null } };

export const Read: Story = { args: { readAt: "2026-12-10T03:00:00Z" } };
