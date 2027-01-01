export type ManualUsageResult = "completed" | "stuck";

export type ManualUsageSummaryResponse = {
	manualId: string;
	readerCount: number;
	usageUserCount: number;
	usageCount: number;
	mostFrequentStuckStepNumber: number | null;
	mostFrequentStuckCount: number;
};

export type ManualUsageStepOption = {
	stepNumber: number;
	instruction: string;
};

export type ManualUsageSource = {
	latestVersionNumber: number | null;
	steps: ManualUsageStepOption[];
};

export type ManualUsageInput = {
	usageResult: ManualUsageResult;
	stuckStepNumber: number | null;
};
