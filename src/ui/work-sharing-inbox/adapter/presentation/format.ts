import type { WorkSharingRequestInboxStatus } from "../../domain/WorkSharingRequestInbox";

export const workSharingRequestStatusLabels: Record<
	WorkSharingRequestInboxStatus,
	string
> = {
	unanswered: "未対応",
	shared: "共有済み",
	manualReviewRequested: "マニュアル確認",
};

export const formatMonthDay = (utcIsoText: string): string => {
	const date = new Date(utcIsoText);
	const month = String(date.getUTCMonth() + 1).padStart(2, "0");
	const day = String(date.getUTCDate()).padStart(2, "0");
	return `${month}/${day}`;
};

export const formatUtcDateTime = (utcIsoText: string): string => {
	const date = new Date(utcIsoText);
	const day = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
	const time = `${String(date.getUTCHours()).padStart(2, "0")}:${String(date.getUTCMinutes()).padStart(2, "0")}`;
	return `${day} ${time}`;
};

export const formatMinutesAsHoursAndMinutes = (
	totalMinutes: number,
): string => {
	const hours = Math.floor(totalMinutes / 60);
	const minutes = totalMinutes % 60;
	return hours === 0 ? `${minutes}分` : `${hours}時間${minutes}分`;
};
