import type { Meta, StoryObj } from "@storybook/react";
import { PasswordResetRequestForm } from "./PasswordResetRequestForm";
const meta = { component: PasswordResetRequestForm } satisfies Meta<
	typeof PasswordResetRequestForm
>;
export default meta;
export const Default: StoryObj<typeof meta> = {
	args: { isSubmitting: false, onSubmit: () => undefined },
};
