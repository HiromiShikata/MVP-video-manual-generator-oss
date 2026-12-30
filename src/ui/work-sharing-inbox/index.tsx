import { useState } from "react";
import { WorkSharingSessionPage } from "../work-sharing-session";
import type { SharingSessionMode } from "../work-sharing-session/domain/WorkSharingSessionScreen";
import { SkillRequestsSections } from "./adapter/presentation/SkillRequestsSections";
import { WorkSharingRequestInboxScreen } from "./adapter/presentation/WorkSharingRequestInboxScreen";
import { useSkillRequestInbox } from "./adapter/repository/useSkillRequestInbox";
import { useWorkSharingRequestInbox } from "./adapter/repository/useWorkSharingRequestInbox";

export const WorkSharingRequestInboxPage = ({
	selectedWorkSharingRequestId = null,
	onSelectWorkSharingRequest = () => {},
	skillMapEnabled = false,
}: {
	selectedWorkSharingRequestId?: string | null;
	onSelectWorkSharingRequest?: (workSharingRequestId: string) => void;
	skillMapEnabled?: boolean;
}) => {
	const [session, setSession] = useState<{
		id: string;
		mode: SharingSessionMode;
		title: string;
		ended: boolean;
	} | null>(null);
	const skillRequests = useSkillRequestInbox(skillMapEnabled);
	const repository = useWorkSharingRequestInbox(
		selectedWorkSharingRequestId,
		(id, mode, title, ended) => setSession({ id, mode, title, ended }),
	);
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
			/>
		);
	return (
		<>
			{repository.errorMessage ? (
				<div role="alert">{repository.errorMessage}</div>
			) : null}
			<WorkSharingRequestInboxScreen
				items={repository.items}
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
			/>
			{skillMapEnabled ? (
				<div className="mt-8 flex flex-col gap-4">
					{skillRequests.errorMessage ? (
						<div role="alert">{skillRequests.errorMessage}</div>
					) : null}
					<SkillRequestsSections
						onAnswerQuestion={(manualQuestionId, answerText) =>
							void skillRequests.answer(manualQuestionId, answerText)
						}
						onShareSkillRequest={(skillSharingRequestId) =>
							void repository.start(skillSharingRequestId, "voice")
						}
						questions={skillRequests.questions}
						sharingRequests={skillRequests.sharingRequests}
					/>
				</div>
			) : null}
		</>
	);
};
