export type ManualStatus = "available" | "creating" | "none";

export const formatDailyOccurrenceCount = (
	dailyOccurrenceCount: number,
): string => `${dailyOccurrenceCount.toFixed(1)}回`;

export const formatDailyTimeSpan = (dailyTimeSpentSeconds: number): string => {
	const totalMinutes = Math.round(dailyTimeSpentSeconds / 60);
	const hours = Math.floor(totalMinutes / 60);
	const minutes = totalMinutes % 60;
	if (hours === 0) return `${minutes}分`;
	return `${hours}時間${minutes.toString().padStart(2, "0")}分`;
};

export const formatWorkingTimeSharePercent = (
	workingTimeSharePercent: number,
): string => `${Math.round(workingTimeSharePercent)}%`;

export const manualStatusLabel: Record<ManualStatus, string> = {
	available: "あり",
	creating: "作成中",
	none: "なし",
};
