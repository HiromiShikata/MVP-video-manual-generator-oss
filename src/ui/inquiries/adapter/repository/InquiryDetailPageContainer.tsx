import { useState } from "react";
import type { CurrentUser } from "../../../currentUser";
import { InquiryDetailPage } from "../presentation/InquiryDetailPage";
import {
	approveInquiryReplyDraft,
	createPersonInquiryReplyDraft,
} from "./inquiryApiClient";
import { useInquiryDetail } from "./useInquiryDetail";

const toError = (error: unknown): Error =>
	error instanceof Error ? error : new Error(String(error));

export const InquiryDetailPageContainer = ({
	inquiryId,
	currentUser,
}: {
	inquiryId: string;
	currentUser: CurrentUser;
}) => {
	const detailState = useInquiryDetail(inquiryId);
	const draftFailure = (() => {
		const params = new URLSearchParams(window.location.search);
		const failure = params.get("draftFailure");
		if (failure === "dailyLimitReached") {
			const availableAt = params.get("availableAt");
			return availableAt === null
				? { kind: "failed" as const }
				: { kind: "dailyLimitReached" as const, availableAt };
		}
		return failure === "failed" ? { kind: "failed" as const } : null;
	})();
	const [approvingDraftId, setApprovingDraftId] = useState<string | null>(null);
	const [approveError, setApproveError] = useState<Error | null>(null);
	const [personReplyText, setPersonReplyText] = useState("");
	const [personReplySaving, setPersonReplySaving] = useState(false);
	const [personReplyError, setPersonReplyError] = useState<Error | null>(null);
	const onApprove = (inquiryReplyDraftId: string) => {
		setApprovingDraftId(inquiryReplyDraftId);
		setApproveError(null);
		approveInquiryReplyDraft(inquiryReplyDraftId)
			.then(() => detailState.reload())
			.catch((error: unknown) => setApproveError(toError(error)))
			.finally(() => setApprovingDraftId(null));
	};
	const onSavePersonReply = () => {
		setPersonReplySaving(true);
		setPersonReplyError(null);
		createPersonInquiryReplyDraft(inquiryId, personReplyText)
			.then(() => {
				setPersonReplyText("");
				detailState.reload();
			})
			.catch((error: unknown) => setPersonReplyError(toError(error)))
			.finally(() => setPersonReplySaving(false));
	};
	return (
		<InquiryDetailPage
			inquiry={detailState.inquiry}
			replyDrafts={detailState.replyDrafts}
			loading={detailState.loading}
			loadError={detailState.error}
			canApprove={currentUser.permissionCodes.includes("shareKnowledge")}
			approvingDraftId={approvingDraftId}
			approveError={approveError}
			personReplyText={personReplyText}
			personReplySaving={personReplySaving}
			personReplyError={personReplyError}
			draftFailure={draftFailure}
			onChangePersonReplyText={setPersonReplyText}
			onApprove={onApprove}
			onSavePersonReply={onSavePersonReply}
		/>
	);
};
