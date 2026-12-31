import type { WorkSharingRequestInboxItem } from "../../domain/WorkSharingRequestInbox";

export type WorkSharingRequestRecord = Omit<
	WorkSharingRequestInboxItem,
	"title"
> & {
	workId: string;
	workName: string;
};

export const toWorkSharingRequestInboxItem = (
	record: WorkSharingRequestRecord,
): WorkSharingRequestInboxItem => ({
	workSharingRequestId: record.workSharingRequestId,
	title: record.workName,
	deliveredAt: record.deliveredAt,
	requestStatus: record.requestStatus,
	estimatedRequiredMinutes: record.estimatedRequiredMinutes,
});
