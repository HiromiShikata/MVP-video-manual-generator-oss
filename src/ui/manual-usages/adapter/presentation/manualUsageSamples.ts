import type {
	ManualUsageSource,
	ManualUsageSummaryResponse,
} from "../../domain/manualUsagePayload";

export const sampleManualUsageSummary: ManualUsageSummaryResponse = {
	manualId: "manual-sample-invoice",
	readerCount: 12,
	usageUserCount: 5,
	usageCount: 9,
	mostFrequentStuckStepNumber: 3,
	mostFrequentStuckCount: 4,
};

export const sampleNoStuckManualUsageSummary: ManualUsageSummaryResponse = {
	...sampleManualUsageSummary,
	mostFrequentStuckStepNumber: null,
	mostFrequentStuckCount: 0,
};

export const sampleManualUsageSource: ManualUsageSource = {
	latestVersionNumber: 2,
	steps: [
		{ stepNumber: 1, instruction: "架空の請求書を開く" },
		{ stepNumber: 2, instruction: "取引先の番号を入力する" },
		{ stepNumber: 3, instruction: "金額の欄を照合する" },
	],
};
