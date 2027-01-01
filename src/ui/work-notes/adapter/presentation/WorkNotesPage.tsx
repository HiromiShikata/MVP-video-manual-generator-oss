import { BookOpen, NotebookPen, Plus } from "lucide-react";
import type {
	WorkNoteResponse,
	WorkNoteWorkResponse,
} from "../../domain/workNotePayload";
import { WorkNoteList } from "./WorkNoteList";
import { WorkNoteWorkList } from "./WorkNoteWorkList";
import { describeWorkNoteError } from "./workNoteMessages";

export interface WorkNotesPageProperties {
	works: WorkNoteWorkResponse[];
	worksLoading: boolean;
	worksError: Error | null;
	selectedWorkId: string | null;
	notes: WorkNoteResponse[];
	notesLoading: boolean;
	notesError: Error | null;
	manualDraftCreating: boolean;
	manualDraftError: Error | null;
	onSelectWork: (workId: string) => void;
	onWriteNote: () => void;
	onCreateManualDraft: () => void;
}

export const WorkNotesPage = ({
	works,
	worksLoading,
	worksError,
	selectedWorkId,
	notes,
	notesLoading,
	notesError,
	manualDraftCreating,
	manualDraftError,
	onSelectWork,
	onWriteNote,
	onCreateManualDraft,
}: WorkNotesPageProperties) => {
	const selectedWork =
		works.find((work) => work.workId === selectedWorkId) ?? null;
	const canCreateManualDraft =
		selectedWork !== null &&
		selectedWork.workNoteCount >= 1 &&
		!manualDraftCreating;
	return (
		<section className="flex flex-col gap-6">
			<header className="flex flex-wrap items-center justify-between gap-3">
				<h1 className="text-xl font-semibold text-neutral-950">業務メモ</h1>
				<button
					type="button"
					onClick={onWriteNote}
					className="flex items-center gap-2 rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700"
				>
					<Plus size={16} aria-hidden="true" />
					メモを書く
				</button>
			</header>
			{worksLoading ? <p>読み込み中</p> : null}
			{worksError ? (
				<div role="alert" className="text-sm text-red-700">
					{worksError.message}
				</div>
			) : null}
			{!worksLoading && worksError === null && works.length === 0 ? (
				<div className="flex flex-col items-start gap-3 rounded-md border border-dashed border-neutral-300 bg-white p-6">
					<NotebookPen size={24} aria-hidden="true" />
					<p className="font-medium">業務メモはまだありません</p>
					<button
						type="button"
						onClick={onWriteNote}
						className="rounded-md bg-neutral-900 px-4 py-2 text-sm text-white hover:bg-neutral-700"
					>
						メモを書く
					</button>
				</div>
			) : null}
			{works.length > 0 ? (
				<div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
					<WorkNoteWorkList
						works={works}
						selectedWorkId={selectedWorkId}
						onSelectWork={onSelectWork}
					/>
					<div className="flex min-w-0 flex-col gap-4">
						{selectedWork === null ? (
							<div className="flex flex-col items-start gap-3 rounded-md border border-dashed border-neutral-300 bg-white p-6">
								<NotebookPen size={24} aria-hidden="true" />
								<p className="font-medium">業務を選ぶとメモが表示されます</p>
							</div>
						) : (
							<>
								<div className="flex flex-wrap items-center justify-between gap-3">
									<h2 className="min-w-0 break-words text-lg font-semibold">
										{selectedWork.workName}
									</h2>
									<button
										type="button"
										onClick={onCreateManualDraft}
										disabled={!canCreateManualDraft}
										className="flex items-center gap-2 rounded-md border border-neutral-900 px-4 py-2 text-sm font-medium hover:bg-neutral-100 disabled:border-neutral-300 disabled:text-neutral-400"
									>
										<BookOpen size={16} aria-hidden="true" />
										{manualDraftCreating ? "作成中" : "マニュアルを作る"}
									</button>
								</div>
								{manualDraftCreating ? (
									<p role="status" className="text-sm text-neutral-700">
										AI がマニュアルの案を作っています。数十秒かかります
									</p>
								) : null}
								{manualDraftError ? (
									<div role="alert" className="text-sm text-red-700">
										{describeWorkNoteError(manualDraftError)}
									</div>
								) : null}
								{notesLoading ? <p>読み込み中</p> : null}
								{notesError ? (
									<div role="alert" className="text-sm text-red-700">
										{notesError.message}
									</div>
								) : null}
								{!notesLoading && notes.length === 0 ? (
									<div className="flex flex-col gap-1 rounded-md border border-dashed border-neutral-300 bg-white p-4 text-sm">
										<p className="font-medium">メモはまだありません</p>
										<p className="text-neutral-600">
											メモを書くとマニュアルを作れます
										</p>
									</div>
								) : null}
								<WorkNoteList notes={notes} />
							</>
						)}
					</div>
				</div>
			) : null}
		</section>
	);
};
