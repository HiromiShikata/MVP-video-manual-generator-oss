import type { Meta, StoryObj } from "@storybook/react";
import { TenantExportButton } from "./TenantExportButton";
const meta = { component: TenantExportButton } satisfies Meta<
	typeof TenantExportButton
>;
export default meta;
export const Default: StoryObj<typeof meta> = {
	args: { showExport: true, onExport: () => undefined },
};
