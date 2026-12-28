import { WorkListTable } from "./WorkListTable";

export default {
	title: "Work List/WorkListTable",
	component: WorkListTable,
};

export const Default = {
	args: {
		rows: [
			{
				workId: "work-monthly-profit-summary",
				workName: "月次の部門別損益集計",
				userStatistics: [
					{
						userId: "user-aoi-mizuno",
						userDisplayName: "利用者 E",
						dailyOccurrenceCount: 1,
						dailyTimeSpentSeconds: 5520,
						workingTimeSharePercent: 19,
					},
					{
						userId: "user-kenta-naruse",
						userDisplayName: "利用者 F",
						dailyOccurrenceCount: 0.4,
						dailyTimeSpentSeconds: 1980,
						workingTimeSharePercent: 7,
					},
				],
				manualStatus: "available",
			},
			{
				workId: "work-expense-review",
				workName: "経費精算の内容確認",
				userStatistics: [
					{
						userId: "user-aoi-mizuno",
						userDisplayName: "利用者 E",
						dailyOccurrenceCount: 6.1,
						dailyTimeSpentSeconds: 3480,
						workingTimeSharePercent: 12,
					},
					{
						userId: "user-kenta-naruse",
						userDisplayName: "利用者 F",
						dailyOccurrenceCount: 2.4,
						dailyTimeSpentSeconds: 3900,
						workingTimeSharePercent: 8.5,
					},
				],
				manualStatus: "creating",
			},
			{
				workId: "work-fixed-asset-ledger",
				workName: "固定資産台帳の更新",
				userStatistics: [
					{
						userId: "user-rina-fujimoto",
						userDisplayName: "利用者 G",
						dailyOccurrenceCount: 0.3,
						dailyTimeSpentSeconds: 720,
						workingTimeSharePercent: 3,
					},
				],
				manualStatus: "none",
			},
		],
	},
};
