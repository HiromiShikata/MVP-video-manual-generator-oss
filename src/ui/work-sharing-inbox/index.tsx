import { useEffect, useState } from "react";
import { WorkSharingSessionPage } from "../work-sharing-session";
import type { SharingSessionMode } from "../work-sharing-session/domain/WorkSharingSessionScreen";
import type { DateDisplayZone } from "./adapter/presentation/format";
import { WorkSharingRequestInboxScreen } from "./adapter/presentation/WorkSharingRequestInboxScreen";
import { useWorkSharingRequestInbox } from "./adapter/repository/useWorkSharingRequestInbox";

export const WorkSharingRequestInboxPage = ({
	selectedWorkSharingRequestId = null,
	onSelectWorkSharingRequest = () => {},
	dateDisplayZone = "utc",
	workNameTitles = false,
	onUnhandledRequestCountChange,
}: {
	selectedWorkSharingRequestId?: string | null;
	onSelectWorkSharingRequest?: (workSharingRequestId: string) => void;
	dateDisplayZone?: DateDisplayZone;
	workNameTitles?: boolean;
	onUnhandledRequestCountChange?: (count: number) => void;
}) => {
	const [session, setSession] = useState<{
		id: string;
		mode: SharingSessionMode;
		title: string;
		ended: boolean;
	} | null>(null);
	const repository = useWorkSharingRequestInbox(
		selectedWorkSharingRequestId,
		(id, mode, title, ended) => {
			setSession({ id, mode, title, ended });
			if (ended) void repository.reload();
		},
		workNameTitles,
	);
	useEffect(() => {
		if (!repository.loaded) return;
		onUnhandledRequestCountChange?.(
			repository.items.filter((item) => item.requestStatus === "unanswered")
				.length,
		);
	}, [repository.loaded, repository.items, onUnhandledRequestCountChange]);
	const onSelectRequest = (workSharingRequestId: string) => {
		onSelectWorkSharingRequest(workSharingRequestId);
		void repository.select(workSharingRequestId);
	};
	if (session !== null)
		return (
			<WorkSharingSessionPage
				workSharingSessionId={session.id}
				sharingMode={session.mode}
				breadcrumbTitle={session.title}
				ended={session.ended}
				onSharingEnded={() => void repository.reload()}
			/>
		);
	return (
		<>
			{repository.errorMessage ? (
				<div role="alert">{repository.errorMessage}</div>
			) : null}
			<WorkSharingRequestInboxScreen
				items={repository.items}
				loaded={repository.loaded}
				selectedDetail={repository.selectedDetail}
				unreadWorkSharingRequestIds={repository.items
					.filter((item) => item.requestStatus === "unanswered")
					.map((item) => item.workSharingRequestId)}
				replyText={repository.replyText}
				onSelectWorkSharingRequest={onSelectRequest}
				onReplyTextChange={repository.setReplyText}
				onStartVoiceSharing={(id) => void repository.start(id, "voice")}
				onStartChatSharing={(id) => void repository.start(id, "chat")}
				onSendReply={(id, text) => void repository.sendReply(id, text)}
				dateDisplayZone={dateDisplayZone}
			/>
		</>
	);
};
