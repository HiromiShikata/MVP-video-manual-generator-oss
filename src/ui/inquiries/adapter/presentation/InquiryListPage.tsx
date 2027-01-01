import { CircleHelp, Send } from "lucide-react";
import type { InquiryApiError } from "../../domain/inquiryApiError";
import type { InquiryResponse } from "../../domain/inquiryPayload";
import { INQUIRY_TEXT_MAXIMUM_CHARACTERS } from "../../domain/inquiryPayload";
import { InquiryStatusBadge } from "./InquiryStatusBadge";
import { describeInquiryError, formatInquiryTime } from "./inquiryMessages";

export interface InquiryListPageProperties {
	inquiries: InquiryResponse[];
	total: number;
	loading: boolean;
	loadError: Error | null;
	inputText: string;
	submitting: boolean;
	submitError: InquiryApiError | Error | null;
	onChangeInputText: (text: string) => void;
	onSubmit: () => void;
}

export const InquiryListPage = ({
	inquiries,
	total,
	loading,
	loadError,
	inputText,
	submitting,
	submitError,
	onChangeInputText,
	onSubmit,
}: InquiryListPageProperties) => {
	const length = inputText.length;
	const overLimit = length > INQUIRY_TEXT_MAXIMUM_CHARACTERS;
	const canSubmit = inputText.trim() !== "" && !overLimit && !submitting;
	return (
		<section className="mx-auto flex w-full max-w-3xl flex-col gap-6">
			<h1 className="text-xl font-semibold text-neutral-950">問い合わせ</h1>
			<form
				className="flex flex-col gap-3 rounded-md border border-neutral-200 bg-white p-4"
				onSubmit={(event) => {
					event.preventDefault();
					if (canSubmit) onSubmit();
				}}
			>
				<label htmlFor="inquiry-text" className="text-sm font-medium">
					問い合わせ内容
				</label>
				<textarea
					id="inquiry-text"
					value={inputText}
					onChange={(event) => onChangeInputText(event.target.value)}
					rows={4}
					className="w-full min-w-0 rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm"
				/>
				<div className="flex flex-wrap items-center justify-between gap-3">
					<span
						className={`text-xs ${overLimit ? "text-red-700" : "text-neutral-600"}`}
					>
						{`${length} / ${INQUIRY_TEXT_MAXIMUM_CHARACTERS} 文字`}
					</span>
					<button
						type="submit"
						disabled={!canSubmit}
						className="flex items-center gap-2 rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:bg-neutral-300"
					>
						<Send size={16} aria-hidden="true" />
						問い合わせる
					</button>
				</div>
				{submitError ? (
					<div role="alert" className="text-sm text-red-700">
						{describeInquiryError(submitError)}
					</div>
				) : null}
			</form>
			{loading ? <p className="text-sm">読み込み中</p> : null}
			{loadError ? (
				<div role="alert" className="text-sm text-red-700">
					{loadError.message}
				</div>
			) : null}
			{!loading && loadError === null && inquiries.length === 0 ? (
				<div className="flex flex-col items-start gap-2 rounded-md border border-dashed border-neutral-300 bg-white p-6">
					<CircleHelp size={24} aria-hidden="true" />
					<p className="font-medium">問い合わせはまだありません</p>
				</div>
			) : null}
			{inquiries.length > 0 ? (
				<div className="flex flex-col gap-2">
					<p className="text-xs text-neutral-600">{`全 ${total} 件`}</p>
					<ul className="flex flex-col gap-2">
						{inquiries.map((inquiry) => (
							<li key={inquiry.inquiryId}>
								<a
									href={`/inquiries/${encodeURIComponent(inquiry.inquiryId)}`}
									className="flex flex-col gap-2 rounded-md border border-neutral-200 bg-white p-4 hover:bg-neutral-100"
								>
									<div className="flex flex-wrap items-center justify-between gap-2">
										<InquiryStatusBadge status={inquiry.status} />
										<div className="flex flex-wrap items-center gap-3 text-xs text-neutral-600">
											<span>{inquiry.askedByDisplayName}</span>
											<time dateTime={inquiry.askedAt}>
												{formatInquiryTime(inquiry.askedAt)}
											</time>
										</div>
									</div>
									<span className="line-clamp-2 break-words text-sm font-medium">
										{inquiry.inquiryText}
									</span>
								</a>
							</li>
						))}
					</ul>
				</div>
			) : null}
		</section>
	);
};
