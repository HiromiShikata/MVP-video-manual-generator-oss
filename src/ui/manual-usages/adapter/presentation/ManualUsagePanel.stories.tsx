import type { Meta, StoryObj } from "@storybook/react";
import { ManualUsageApiError } from "../../domain/manualUsageApiError";
import { ManualUsagePanel } from "./ManualUsagePanel";
import {
	sampleManualUsageSource,
	sampleManualUsageSummary,
	sampleNoStuckManualUsageSummary,
} from "./manualUsageSamples";

const meta = {
	title: "Manual Usages/ManualUsagePanel",
	component: ManualUsagePanel,
	args: {
		summary: sampleManualUsageSummary,
		loading: false,
		loadError: null,
		source: sampleManualUsageSource,
		recording: false,
		recordError: null,
		onRecord: () => undefined,
	},
} satisfies Meta<typeof ManualUsagePanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithUsages: Story = {};
export const NoStuckYet: Story = {
	args: { summary: sampleNoStuckManualUsageSummary },
};
export const Loading: Story = {
	args: { summary: null, loading: true, source: null },
};
export const Recording: Story = { args: { recording: true } };
export const NoVersionYet: Story = {
	args: {
		source: { latestVersionNumber: null, steps: [] },
	},
};
export const RecordFailed: Story = {
	args: {
		recordError: new ManualUsageApiError(
			403,
			"このマニュアルの利用を記録する権限がありません",
		),
	},
};
export const LoadFailed: Story = {
	args: {
		summary: null,
		source: null,
		loadError: new ManualUsageApiError(404, "このマニュアルが見つかりません"),
	},
};
