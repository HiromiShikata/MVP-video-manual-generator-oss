import type { Meta, StoryObj } from "@storybook/react";
import { PasswordResetConfirmForm } from "./PasswordResetConfirmForm";
const meta = { component: PasswordResetConfirmForm } satisfies Meta<
	typeof PasswordResetConfirmForm
>;
export default meta;
export const Default: StoryObj<typeof meta> = {
	args: { isSubmitting: false, onSubmit: () => undefined },
};
