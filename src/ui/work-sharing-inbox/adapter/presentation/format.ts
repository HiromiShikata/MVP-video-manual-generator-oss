import type { WorkSharingRequestInboxStatus } from "../../domain/WorkSharingRequestInbox";

export type DateDisplayZone = "utc" | "device";

export const workSharingRequestStatusLabels: Record<
	WorkSharingRequestInboxStatus,
	string
> = {
	unanswered: "未対応",
	shared: "共有済み",
	manualReviewRequested: "マニュアル確認",
};

export const formatMonthDay = (
	utcIsoText: string,
	zone: DateDisplayZone = "utc",
): string => {
	const date = new Date(utcIsoText);
	const month = String(
		(zone === "device" ? date.getMonth() : date.getUTCMonth()) + 1,
	).padStart(2, "0");
	const day = String(
		zone === "device" ? date.getDate() : date.getUTCDate(),
	).padStart(2, "0");
	return `${month}/${day}`;
};

export const formatUtcDateTime = (
	utcIsoText: string,
	zone: DateDisplayZone = "utc",
): string => {
	const date = new Date(utcIsoText);
	const isDevice = zone === "device";
	const year = isDevice ? date.getFullYear() : date.getUTCFullYear();
	const month = (isDevice ? date.getMonth() : date.getUTCMonth()) + 1;
	const dayOfMonth = isDevice ? date.getDate() : date.getUTCDate();
	const hours = isDevice ? date.getHours() : date.getUTCHours();
	const minutes = isDevice ? date.getMinutes() : date.getUTCMinutes();
	const day = `${year}-${String(month).padStart(2, "0")}-${String(dayOfMonth).padStart(2, "0")}`;
	const time = `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
	return `${day} ${time}`;
};

export const formatMinutesAsHoursAndMinutes = (
	totalMinutes: number,
): string => {
	const hours = Math.floor(totalMinutes / 60);
	const minutes = totalMinutes % 60;
	return hours === 0 ? `${minutes}分` : `${hours}時間${minutes}分`;
};
