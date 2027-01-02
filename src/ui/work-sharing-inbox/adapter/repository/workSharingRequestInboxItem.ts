import type { WorkSharingRequestInboxItem } from "../../domain/WorkSharingRequestInbox";

export type WorkSharingRequestRecord = Omit<
	WorkSharingRequestInboxItem,
	"title"
> & {
	workId: string;
	workName: string;
};

export const workSharingRequestTitle = (workName: string): string =>
	workName === "" ? "" : `「${workName}」の手順を共有してください`;

export const toWorkSharingRequestInboxItem = (
	record: WorkSharingRequestRecord,
): WorkSharingRequestInboxItem => ({
	workSharingRequestId: record.workSharingRequestId,
	title: workSharingRequestTitle(record.workName),
	deliveredAt: record.deliveredAt,
	requestStatus: record.requestStatus,
	estimatedRequiredMinutes: record.estimatedRequiredMinutes,
});
