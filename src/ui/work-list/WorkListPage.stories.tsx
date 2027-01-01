import type { Meta, StoryObj } from "@storybook/react";
import type { WorkListGetResult } from "../../usecase/workList/WorkListGetUseCase";
import { withEmptyStateFlagOn } from "../EmptyListLine";
import { WorkListPage } from "./WorkListPage";

const analyzedData: Extract<WorkListGetResult, { status: "analyzed" }> = {
	status: "analyzed",
	analyzedAt: "2026-01-15T00:30:00.000Z",
	analyzedRecordingDayCount: 3,
	recorderCount: 2,
	rows: [
		{
			workId: "work-expense-review",
			workName: "経費精算の内容確認",
			dailyOccurrenceCount: 6.1,
			dailyTimeSpentSeconds: 3480,
			userStatistics: [
				{
					userId: "user-yamamoto",
					userDisplayName: "架空 利用者",
					dailyOccurrenceCount: 6.1,
					dailyTimeSpentSeconds: 3480,
					workingTimeSharePercent: 12,
				},
			],
			manualStatus: "creating",
		},
	],
};

const workListPageMeta = {
	title: "Work List/WorkListPage",
	component: WorkListPage,
	decorators: [withEmptyStateFlagOn],
} satisfies Meta<typeof WorkListPage>;

export default workListPageMeta;
type WorkListPageStory = StoryObj<typeof workListPageMeta>;

export const Screen04Analyzed: WorkListPageStory = {
	args: { loading: false, error: null, data: analyzedData },
};

export const Screen06AnalyzedEmpty: WorkListPageStory = {
	args: {
		loading: false,
		error: null,
		data: { ...analyzedData, rows: [] },
	},
};

export const Screen05BeforeAnalysis: WorkListPageStory = {
	args: {
		loading: false,
		error: null,
		data: { status: "pending", recordedDayCount: 2, requiredDayCount: 3 },
	},
};

export const Screen04WithSkillMap: WorkListPageStory = {
	args: {
		loading: false,
		error: null,
		data: analyzedData,
		skillMap: {
			selectedWorkIds: [],
			onToggleWork: () => undefined,
			skills: [{ skillId: "skill-1", skillName: "請求書の登録" }],
			organizations: [
				{ organizationId: "org-general", organizationName: "総務部" },
				{ organizationId: "org-accounting", organizationName: "経理部" },
			],
			defaultOrganizationIds: ["org-general"],
			errorMessage: null,
			onSubmit: () => undefined,
		},
	},
};

export const LoadFailed: WorkListPageStory = {
	args: {
		loading: false,
		error: new Error("業務一覧を取得できませんでした"),
		data: null,
	},
};
