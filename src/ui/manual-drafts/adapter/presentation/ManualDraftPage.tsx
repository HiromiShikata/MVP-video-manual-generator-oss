import { ModalDialog } from "../../../modal-dialog/ModalDialog";
import type { WorkNoteResponse } from "../../../work-notes/domain/workNotePayload";
import { formatUtcDateTime } from "../../../work-sharing-inbox/adapter/presentation/format";
import type {
	ManualDraftForm,
	ManualDraftFormProblem,
} from "../../domain/manualDraftForm";
import type { ManualDraftResponse } from "../../domain/manualDraftPayload";

export type ManualDraftActionError = {
	message: string;
	availableAt: string | null;
};

export type ManualDraftPageProperties = {
	status: "loading" | "notFound" | "failed" | "ready";
	failureMessage: string | null;
	draft: ManualDraftResponse | null;
	form: ManualDraftForm | null;
	dirty: boolean;
	problems: ManualDraftFormProblem[];
	saving: boolean;
	saved: boolean;
	publishing: boolean;
	actionError: ManualDraftActionError | null;
	publishDialogOpen: boolean;
	workListHref: string;
	onChangePrerequisitesText: (text: string) => void;
	onChangeStepTitle: (stepIndex: number, text: string) => void;
	onChangeStepBody: (stepIndex: number, text: string) => void;
	onChangeCompletionCriteriaText: (text: string) => void;
	onSave: () => void;
	onOpenPublishDialog: () => void;
	onClosePublishDialog: () => void;
	onConfirmPublish: () => void;
};

const dateTimeText = (iso: string): string => formatUtcDateTime(iso, "device");

const problemText = (problem: ManualDraftFormProblem): string => {
	switch (problem.code) {
		case "stepsEmpty":
			return "手順を 1 つ以上入れてください";
		case "stepTitleEmpty":
			return `手順 ${problem.stepIndex + 1} の見出しを入れてください`;
		case "stepBodyEmpty":
			return `手順 ${problem.stepIndex + 1} の本文を入れてください`;
		case "completionCriteriaEmpty":
			return "完了の条件を 1 つ以上入れてください";
	}
};

const inputClassName =
	"w-full min-w-0 rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 read-only:bg-neutral-50 focus:border-neutral-900 focus:outline-none";

const NoteBasis = ({ note }: { note: WorkNoteResponse }) => (
	<li className="flex flex-col gap-1 rounded-md bg-neutral-50 p-3 text-sm">
		<span className="flex flex-wrap gap-x-3 text-xs text-neutral-500">
			<span>{note.authorDisplayName}</span>
			<time dateTime={note.createdAt}>{dateTimeText(note.createdAt)}</time>
		</span>
		<p className="whitespace-pre-wrap break-words">{note.noteText}</p>
	</li>
);

const ManualDraftStatusPanel = ({
	title,
	message,
	backHref,
}: {
	title: string;
	message: string | null;
	backHref: string;
}) => (
	<section className="flex flex-col items-start gap-3 rounded-md border border-dashed border-neutral-300 bg-white p-6">
		<h1 className="text-xl font-semibold text-neutral-950">{title}</h1>
		{message ? <p role="alert">{message}</p> : null}
		<a href={backHref} className="text-sm underline underline-offset-4">
			業務メモに戻る
		</a>
	</section>
);

export const ManualDraftPage = ({
	status,
	failureMessage,
	draft,
	form,
	dirty,
	problems,
	saving,
	saved,
	publishing,
	actionError,
	publishDialogOpen,
	workListHref,
	onChangePrerequisitesText,
	onChangeStepTitle,
	onChangeStepBody,
	onChangeCompletionCriteriaText,
	onSave,
	onOpenPublishDialog,
	onClosePublishDialog,
	onConfirmPublish,
}: ManualDraftPageProperties) => {
	if (status === "loading")
		return <p className="text-sm text-neutral-600">読み込み中</p>;
	if (status === "notFound")
		return (
			<ManualDraftStatusPanel
				title="マニュアルの案が見つかりません"
				message={null}
				backHref={workListHref}
			/>
		);
	if (status === "failed" || draft === null || form === null)
		return (
			<ManualDraftStatusPanel
				title="マニュアルの案を開けません"
				message={failureMessage}
				backHref={workListHref}
			/>
		);

	const published = draft.publishedAt !== null;
	const editable = !published;
	const canSave = editable && dirty && problems.length === 0 && !saving;
	const canPublish = editable && !dirty && problems.length === 0 && !publishing;
	const prerequisiteLines = form.prerequisitesText.trim() !== "";

	return (
		<article className="flex flex-col gap-6">
			<header className="flex flex-col gap-2">
				<a href={workListHref} className="text-sm underline underline-offset-4">
					業務メモに戻る
				</a>
				<div className="flex flex-wrap items-center justify-between gap-3">
					<h1 className="min-w-0 break-words text-xl font-semibold text-neutral-950">
						{draft.workName}
					</h1>
					<span className="rounded-md bg-neutral-100 px-3 py-1 text-sm font-medium">
						{published ? "公開済み" : "案（未公開）"}
					</span>
				</div>
				<p className="text-xs text-neutral-500">
					作成{" "}
					<time dateTime={draft.createdAt}>
						{dateTimeText(draft.createdAt)}
					</time>
				</p>
			</header>

			{problems.length > 0 ? (
				<ul role="alert" className="list-disc pl-5 text-sm text-red-700">
					{problems.map((problem) => (
						<li key={JSON.stringify(problem)}>{problemText(problem)}</li>
					))}
				</ul>
			) : null}
			{actionError ? (
				<div role="alert" className="text-sm text-red-700">
					<p>
						{actionError.availableAt
							? `${actionError.message}。${dateTimeText(actionError.availableAt)} 以降に使えます`
							: actionError.message}
					</p>
				</div>
			) : null}
			{saved ? (
				<p role="status" className="text-sm text-neutral-700">
					保存しました
				</p>
			) : null}

			<section
				aria-labelledby="manual-draft-prerequisites"
				className="flex flex-col gap-2"
			>
				<h2 id="manual-draft-prerequisites" className="text-lg font-semibold">
					前提
				</h2>
				{prerequisiteLines ? null : (
					<p className="text-sm text-neutral-600">
						メモに前提の記載がありません
					</p>
				)}
				<label className="flex flex-col gap-1 text-sm">
					<span className="sr-only">前提（1 行に 1 つ）</span>
					<textarea
						rows={3}
						value={form.prerequisitesText}
						readOnly={!editable}
						onChange={(event) => onChangePrerequisitesText(event.target.value)}
						className={inputClassName}
					/>
				</label>
			</section>

			<section
				aria-labelledby="manual-draft-steps"
				className="flex flex-col gap-4"
			>
				<h2 id="manual-draft-steps" className="text-lg font-semibold">
					手順
				</h2>
				{form.steps.map((step, stepIndex) => {
					const stepNumber = stepIndex + 1;
					return (
						<section
							key={`${draft.manualDraftId}-step-${stepNumber}`}
							aria-label={`手順 ${stepNumber}`}
							className="flex flex-col gap-3 rounded-md border border-neutral-200 bg-white p-4"
						>
							<h3 className="text-sm font-semibold text-neutral-600">
								手順 {stepNumber}
							</h3>
							<label className="flex flex-col gap-1 text-sm">
								<span className="text-neutral-700">見出し</span>
								<input
									type="text"
									aria-label={`手順 ${stepNumber} の見出し`}
									value={step.stepTitle}
									readOnly={!editable}
									onChange={(event) =>
										onChangeStepTitle(stepIndex, event.target.value)
									}
									className={inputClassName}
								/>
							</label>
							<label className="flex flex-col gap-1 text-sm">
								<span className="text-neutral-700">本文</span>
								<textarea
									rows={3}
									aria-label={`手順 ${stepNumber} の本文`}
									value={step.stepBody}
									readOnly={!editable}
									onChange={(event) =>
										onChangeStepBody(stepIndex, event.target.value)
									}
									className={inputClassName}
								/>
							</label>
							<div className="flex flex-col gap-2">
								<h4 className="text-xs font-semibold text-neutral-500">
									根拠の業務メモ
								</h4>
								<ol className="flex flex-col gap-2">
									{step.workNotes.map((note) => (
										<NoteBasis key={note.workNoteId} note={note} />
									))}
								</ol>
							</div>
						</section>
					);
				})}
			</section>

			<section
				aria-labelledby="manual-draft-completion"
				className="flex flex-col gap-2"
			>
				<h2 id="manual-draft-completion" className="text-lg font-semibold">
					完了の条件
				</h2>
				<label className="flex flex-col gap-1 text-sm">
					<span className="sr-only">完了の条件（1 行に 1 つ）</span>
					<textarea
						rows={3}
						value={form.completionCriteriaText}
						readOnly={!editable}
						onChange={(event) =>
							onChangeCompletionCriteriaText(event.target.value)
						}
						className={inputClassName}
					/>
				</label>
			</section>

			{editable ? (
				<div className="sticky bottom-0 flex flex-wrap justify-end gap-3 border-t border-neutral-200 bg-white py-3">
					<button
						type="button"
						onClick={onSave}
						disabled={!canSave}
						className="rounded-md border border-neutral-900 px-4 py-2 text-sm font-medium hover:bg-neutral-100 disabled:border-neutral-300 disabled:text-neutral-400"
					>
						保存
					</button>
					<button
						type="button"
						onClick={onOpenPublishDialog}
						disabled={!canPublish}
						className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:bg-neutral-300"
					>
						公開
					</button>
				</div>
			) : null}

			<ModalDialog
				open={publishDialogOpen}
				title="マニュアルを公開しますか"
				onClose={onClosePublishDialog}
				footer={
					<>
						<button
							type="button"
							onClick={onClosePublishDialog}
							className="rounded-md border border-neutral-300 px-4 py-2 text-sm hover:bg-neutral-100"
						>
							キャンセル
						</button>
						<button
							type="button"
							onClick={onConfirmPublish}
							disabled={publishing}
							className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:bg-neutral-300"
						>
							公開する
						</button>
					</>
				}
			>
				<p className="text-sm text-neutral-700">
					公開すると、この内容がマニュアルの今の版になり、ほかの人にも見えます。
				</p>
			</ModalDialog>
		</article>
	);
};
