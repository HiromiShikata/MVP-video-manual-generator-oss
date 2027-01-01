import { useState } from "react";
import { InquiryListPage } from "../presentation/InquiryListPage";
import { createAiInquiryReplyDraft, createInquiry } from "./inquiryApiClient";
import { useInquiryList } from "./useInquiryList";

const toError = (error: unknown): Error =>
	error instanceof Error ? error : new Error(String(error));

export const InquiryListPageContainer = () => {
	const listState = useInquiryList();
	const [inputText, setInputText] = useState("");
	const [submitting, setSubmitting] = useState(false);
	const [submitError, setSubmitError] = useState<Error | null>(null);
	const submit = async () => {
		setSubmitting(true);
		setSubmitError(null);
		let inquiryId: string;
		try {
			const inquiry = await createInquiry(inputText.trim());
			inquiryId = inquiry.inquiryId;
		} catch (error: unknown) {
			setSubmitError(toError(error));
			setSubmitting(false);
			return;
		}
		void listState.reload();
		try {
			await createAiInquiryReplyDraft(inquiryId);
			setInputText("");
			window.location.assign(`/inquiries/${encodeURIComponent(inquiryId)}`);
		} catch (error: unknown) {
			const draftError = toError(error);
			const query =
				draftError instanceof Error &&
				"status" in draftError &&
				draftError.status === 429 &&
				"availableAt" in draftError &&
				typeof draftError.availableAt === "string"
					? `draftFailure=dailyLimitReached&availableAt=${encodeURIComponent(draftError.availableAt)}`
					: "draftFailure=failed";
			setInputText("");
			window.location.assign(
				`/inquiries/${encodeURIComponent(inquiryId)}?${query}`,
			);
		} finally {
			setSubmitting(false);
		}
	};
	return (
		<InquiryListPage
			inquiries={listState.inquiries}
			total={listState.total}
			loading={listState.loading}
			loadError={listState.error}
			inputText={inputText}
			submitting={submitting}
			submitError={submitError}
			onChangeInputText={setInputText}
			onSubmit={() => void submit()}
		/>
	);
};
