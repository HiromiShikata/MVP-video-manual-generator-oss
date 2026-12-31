import { Inbox } from "lucide-react";
import { EmptyListLine, useEmptyStateFlag } from "../../../EmptyListLine";
import type {
	WorkSharingRequestDetail,
	WorkSharingRequestInboxItem,
} from "../../domain/WorkSharingRequestInbox";
import type { DateDisplayZone } from "./format";
import { WorkSharingRequestDetailPanel } from "./WorkSharingRequestDetailPanel";
import { WorkSharingRequestListItem } from "./WorkSharingRequestListItem";

export interface WorkSharingRequestInboxScreenProps {
	items: WorkSharingRequestInboxItem[];
	loaded?: boolean;
	selectedDetail: WorkSharingRequestDetail | null;
	unreadWorkSharingRequestIds: string[];
	replyText: string;
	onSelectWorkSharingRequest: (workSharingRequestId: string) => void;
	onReplyTextChange: (replyText: string) => void;
	onStartVoiceSharing: (workSharingRequestId: string) => void;
	onStartChatSharing: (workSharingRequestId: string) => void;
	onSendReply: (workSharingRequestId: string, replyText: string) => void;
	dateDisplayZone?: DateDisplayZone;
}

export const WorkSharingRequestInboxScreen = ({
	items,
	loaded = true,
	selectedDetail,
	unreadWorkSharingRequestIds,
	replyText,
	onSelectWorkSharingRequest,
	onReplyTextChange,
	onStartVoiceSharing,
	onStartChatSharing,
	onSendReply,
	dateDisplayZone = "utc",
}: WorkSharingRequestInboxScreenProps) => {
	const emptyStateEnabled = useEmptyStateFlag();
	const showsEmptyState = loaded && items.length === 0;
	return (
		<div className="flex flex-col gap-6">
			<h1 className="flex items-center gap-3 text-2xl font-bold text-neutral-950">
				<Inbox aria-hidden="true" className="h-6 w-6" />
				依頼
			</h1>
			{showsEmptyState ? <EmptyListLine objectName="依頼" /> : null}
			{emptyStateEnabled && showsEmptyState ? null : (
				<div className="grid min-w-0 min-h-[480px] grid-cols-1 rounded-lg border border-neutral-200 bg-white md:grid-cols-[360px_minmax(0,1fr)]">
					<ul className="border-b border-neutral-200 md:border-b-0 md:border-r">
						{items.map((item) => (
							<li key={item.workSharingRequestId}>
								<WorkSharingRequestListItem
									item={item}
									selected={
										selectedDetail?.workSharingRequestId ===
										item.workSharingRequestId
									}
									unread={unreadWorkSharingRequestIds.includes(
										item.workSharingRequestId,
									)}
									onSelect={onSelectWorkSharingRequest}
									dateDisplayZone={dateDisplayZone}
								/>
							</li>
						))}
					</ul>
					{selectedDetail ? (
						<WorkSharingRequestDetailPanel
							detail={selectedDetail}
							replyText={replyText}
							onReplyTextChange={onReplyTextChange}
							onStartVoiceSharing={onStartVoiceSharing}
							onStartChatSharing={onStartChatSharing}
							onSendReply={onSendReply}
							dateDisplayZone={dateDisplayZone}
						/>
					) : null}
				</div>
			)}
		</div>
	);
};
