import { ArrowLeft } from "lucide-react";
import {
	type InquiryReplyDraftResponse,
	type InquiryResponse,
	REPLY_TEXT_MAXIMUM_CHARACTERS,
} from "../../domain/inquiryPayload";
import { InquiryReplyDraftCard } from "./InquiryReplyDraftCard";
import { InquiryStatusBadge } from "./InquiryStatusBadge";
import { describeInquiryError, formatInquiryTime } from "./inquiryMessages";

export type InquiryDraftFailure =
	{ kind: "dailyLimitReached"; availableAt: string } | { kind: "failed" };

export interface InquiryDetailPageProperties {
	inquiry: InquiryResponse | null;
	replyDrafts: InquiryReplyDraftResponse[];
	loading: boolean;
	loadError: Error | null;
	canApprove: boolean;
	approvingDraftId: string | null;
	approveError: Error | null;
	personReplyText: string;
	personReplySaving: boolean;
	personReplyError: Error | null;
	draftFailure: InquiryDraftFailure | null;
	onChangePersonReplyText: (text: string) => void;
	onApprove: (inquiryReplyDraftId: string) => void;
	onSavePersonReply: () => void;
}

export const InquiryDetailPage = ({
	inquiry,
	replyDrafts,
	loading,
	loadError,
	canApprove,
	approvingDraftId,
	approveError,
	personReplyText,
	personReplySaving,
	personReplyError,
	draftFailure,
	onChangePersonReplyText,
	onApprove,
	onSavePersonReply,
}: InquiryDetailPageProperties) => {
	const replySaveDisabled =
		personReplySaving ||
		personReplyText.trim() === "" ||
		personReplyText.length > REPLY_TEXT_MAXIMUM_CHARACTERS;
	return (
		<section className="mx-auto flex w-full max-w-3xl flex-col gap-6">
			<a
				href="/inquiries"
				className="flex w-fit items-center gap-2 text-sm text-neutral-700 underline underline-offset-2"
			>
				<ArrowLeft size={16} aria-hidden="true" />
				問い合わせ一覧へ
			</a>
			<h1 className="text-xl font-semibold text-neutral-950">問い合わせ</h1>
			{loading ? <p className="text-sm">読み込み中</p> : null}
			{loadError ? (
				<div role="alert" className="text-sm text-red-700">
					{loadError.message}
				</div>
			) : null}
			{inquiry !== null ? (
				<div className="flex flex-col gap-3 rounded-md border border-neutral-200 bg-white p-4">
					<div className="flex flex-wrap items-center justify-between gap-2">
						<InquiryStatusBadge status={inquiry.status} />
						<div className="flex flex-wrap items-center gap-3 text-xs text-neutral-600">
							<span>{inquiry.askedByDisplayName}</span>
							<time dateTime={inquiry.askedAt}>
								{formatInquiryTime(inquiry.askedAt)}
							</time>
						</div>
					</div>
					<p className="whitespace-pre-wrap break-words text-sm">
						{inquiry.inquiryText}
					</p>
				</div>
			) : null}
			{inquiry !== null ? (
				<div className="flex flex-col gap-3">
					<h2 className="text-lg font-semibold">回答</h2>
					{inquiry.status === "needsPersonReply" && draftFailure !== null ? (
						<div role="alert" className="text-sm font-medium text-amber-900">
							<p>問い合わせは保存しました。回答案は作れませんでした。</p>
							{draftFailure.kind === "dailyLimitReached" ? (
								<p>
									{`AI の利用上限に達しました。${formatInquiryTime(draftFailure.availableAt)} 以降に使えます`}
								</p>
							) : null}
						</div>
					) : inquiry.status === "needsPersonReply" ? (
						<p className="text-sm font-medium text-amber-900">
							担当者の確認が必要です。根拠のマニュアルがないため、担当者が回答を書いてください。
						</p>
					) : null}
					{replyDrafts.map((draft) => (
						<InquiryReplyDraftCard
							key={draft.inquiryReplyDraftId}
							draft={draft}
							canApprove={canApprove}
							approving={approvingDraftId === draft.inquiryReplyDraftId}
							onApprove={onApprove}
						/>
					))}
					{approveError ? (
						<div role="alert" className="text-sm text-red-700">
							{describeInquiryError(approveError)}
						</div>
					) : null}
					<form
						className="flex flex-col gap-3 rounded-md border border-neutral-200 bg-white p-4"
						onSubmit={(event) => {
							event.preventDefault();
							if (!replySaveDisabled) onSavePersonReply();
						}}
					>
						<label htmlFor="person-reply-text" className="text-sm font-medium">
							担当者の回答
						</label>
						<textarea
							id="person-reply-text"
							value={personReplyText}
							onChange={(event) => onChangePersonReplyText(event.target.value)}
							rows={4}
							className="w-full min-w-0 rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm"
						/>
						<div className="flex flex-wrap items-center justify-between gap-3">
							<span className="text-xs text-neutral-600">
								{`${personReplyText.length} / ${REPLY_TEXT_MAXIMUM_CHARACTERS} 文字`}
							</span>
							<button
								type="submit"
								disabled={replySaveDisabled}
								className="rounded-md border border-neutral-900 px-4 py-2 text-sm font-medium hover:bg-neutral-100 disabled:border-neutral-300 disabled:text-neutral-400"
							>
								回答を保存する
							</button>
						</div>
						{personReplyError ? (
							<div role="alert" className="text-sm text-red-700">
								{describeInquiryError(personReplyError)}
							</div>
						) : null}
					</form>
				</div>
			) : null}
		</section>
	);
};
