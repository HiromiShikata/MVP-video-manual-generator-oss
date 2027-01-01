import { useState } from "react";
import { WorkSharingSessionScreen } from "./adapter/presentation/WorkSharingSessionScreen";
import { useWorkSharingSession } from "./adapter/repository/useWorkSharingSession";
import type {
	SharingSessionMethod,
	SharingSessionMode,
} from "./domain/WorkSharingSessionScreen";
export const WorkSharingSessionPage = ({
	workSharingSessionId,
	sharingMode,
	breadcrumbTitle,
	ended,
	onSharingEnded,
}: {
	workSharingSessionId: string;
	sharingMode: SharingSessionMode;
	breadcrumbTitle: string;
	ended?: boolean;
	onSharingEnded?: () => void;
}) => {
	const repository = useWorkSharingSession(
		workSharingSessionId,
		sharingMode,
		ended,
		onSharingEnded,
	);
	const [sharingMethod, setSharingMethod] =
		useState<SharingSessionMethod>("newScreenShare");
	return (
		<>
			{repository.errorMessage ? (
				<div role="alert">{repository.errorMessage}</div>
			) : null}
			<WorkSharingSessionScreen
				breadcrumbTitle={breadcrumbTitle}
				sharingMode={sharingMode}
				sharingMethod={sharingMethod}
				onChangeSharingMethod={setSharingMethod}
				mediaSlot={null}
				timelineStartLabel=""
				timelineEndLabel=""
				timelineProgressPercent={0}
				messages={repository.messages}
				aiReplyPending={repository.aiReplyPending}
				elapsedLabel=""
				microphoneActive={false}
				paused={repository.paused}
				chatDraft={repository.chatDraft}
				onChatDraftChange={repository.setChatDraft}
				onSendChatMessage={(messageText) =>
					void repository.sendMessage(messageText)
				}
				onTogglePause={() => repository.setPaused((current) => !current)}
				onEndSharing={() => void repository.endSharing()}
				ended={repository.ended}
			/>
		</>
	);
};
