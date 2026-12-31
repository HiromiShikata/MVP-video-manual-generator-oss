import { Mic, PenLine } from "lucide-react";
import type { WorkNoteResponse } from "../../domain/workNotePayload";

export interface WorkNoteListProperties {
	notes: WorkNoteResponse[];
}

export const WorkNoteList = ({ notes }: WorkNoteListProperties) => (
	<ol className="flex flex-col gap-3">
		{notes.map((note) => (
			<li
				key={note.workNoteId}
				className="flex min-w-0 gap-3 rounded-md border border-neutral-200 bg-white p-4"
			>
				<span className="mt-1 shrink-0 text-neutral-500">
					{note.inputKind === "voice" ? (
						<Mic size={18} aria-label="音声" />
					) : (
						<PenLine size={18} aria-label="文字" />
					)}
				</span>
				<div className="min-w-0 flex-1">
					<p className="flex flex-wrap items-center gap-x-3 text-xs text-neutral-600">
						<span className="font-medium text-neutral-800">
							{note.authorDisplayName}
						</span>
						<time dateTime={note.createdAt}>
							{new Date(note.createdAt).toLocaleString("ja-JP")}
						</time>
					</p>
					<p className="mt-1 whitespace-pre-wrap break-words">
						{note.noteText}
					</p>
				</div>
			</li>
		))}
	</ol>
);
