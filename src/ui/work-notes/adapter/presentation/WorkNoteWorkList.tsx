import { BookOpen, NotebookPen } from "lucide-react";
import type { WorkNoteWorkResponse } from "../../domain/workNotePayload";

export interface WorkNoteWorkListProperties {
	works: WorkNoteWorkResponse[];
	selectedWorkId: string | null;
	onSelectWork: (workId: string) => void;
}

export const WorkNoteWorkList = ({
	works,
	selectedWorkId,
	onSelectWork,
}: WorkNoteWorkListProperties) => (
	<ul className="flex flex-col divide-y divide-neutral-200 rounded-md border border-neutral-200 bg-white">
		{works.map((work) => {
			const selected = work.workId === selectedWorkId;
			return (
				<li key={work.workId}>
					<button
						type="button"
						aria-pressed={selected}
						onClick={() => onSelectWork(work.workId)}
						className="flex w-full min-w-0 items-center justify-between gap-3 px-4 py-3 text-left hover:bg-neutral-50 aria-pressed:bg-neutral-100"
					>
						<span className="min-w-0 truncate font-medium">
							{work.workName}
						</span>
						<span className="flex shrink-0 items-center gap-3 text-sm text-neutral-600">
							<span className="flex items-center gap-1">
								<NotebookPen size={16} aria-label="メモ数" />
								{work.workNoteCount}
							</span>
							{work.manualId !== null ? (
								<BookOpen size={16} aria-label="マニュアルあり" />
							) : null}
						</span>
					</button>
				</li>
			);
		})}
	</ul>
);
