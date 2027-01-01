import { Mic, Square } from "lucide-react";
import { WorkNoteApiError } from "../../domain/workNoteApiError";
import {
	WORK_NOTE_TEXT_MAX_LENGTH,
	type WorkNoteWorkResponse,
} from "../../domain/workNotePayload";
import { describeWorkNoteError } from "./workNoteMessages";

export type WorkNoteTargetMode = "existing" | "new";

export interface WorkNoteEditorPageProperties {
	works: WorkNoteWorkResponse[];
	targetMode: WorkNoteTargetMode;
	selectedWorkId: string;
	newWorkName: string;
	noteText: string;
	voiceRecording: boolean;
	voiceTranscribing: boolean;
	voiceError: Error | null;
	saving: boolean;
	saveError: Error | null;
	canSave: boolean;
	onChangeTargetMode: (mode: WorkNoteTargetMode) => void;
	onChangeSelectedWorkId: (workId: string) => void;
	onChangeNewWorkName: (name: string) => void;
	onChangeNoteText: (text: string) => void;
	onStartVoiceRecording: () => void;
	onStopVoiceRecording: () => void;
	onSave: () => void;
	onCancel: () => void;
}

const fieldClass =
	"w-full min-w-0 rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm";

export const WorkNoteEditorPage = ({
	works,
	targetMode,
	selectedWorkId,
	newWorkName,
	noteText,
	voiceRecording,
	voiceTranscribing,
	voiceError,
	saving,
	saveError,
	canSave,
	onChangeTargetMode,
	onChangeSelectedWorkId,
	onChangeNewWorkName,
	onChangeNoteText,
	onStartVoiceRecording,
	onStopVoiceRecording,
	onSave,
	onCancel,
}: WorkNoteEditorPageProperties) => {
	const overLimit = noteText.length > WORK_NOTE_TEXT_MAX_LENGTH;
	const voiceLimitReached =
		voiceError instanceof WorkNoteApiError && voiceError.status === 429;
	return (
		<section className="mx-auto flex w-full max-w-2xl flex-col gap-6">
			<h1 className="text-xl font-semibold text-neutral-950">メモを書く</h1>
			<fieldset className="flex flex-col gap-3">
				<legend className="mb-2 text-sm font-medium">業務</legend>
				<div className="flex flex-wrap gap-2">
					<button
						type="button"
						aria-pressed={targetMode === "existing"}
						onClick={() => onChangeTargetMode("existing")}
						className="rounded-md border border-neutral-300 px-3 py-2 text-sm aria-pressed:border-neutral-900 aria-pressed:bg-neutral-900 aria-pressed:text-white"
					>
						既存の業務
					</button>
					<button
						type="button"
						aria-pressed={targetMode === "new"}
						onClick={() => onChangeTargetMode("new")}
						className="rounded-md border border-neutral-300 px-3 py-2 text-sm aria-pressed:border-neutral-900 aria-pressed:bg-neutral-900 aria-pressed:text-white"
					>
						新しい業務
					</button>
				</div>
				{targetMode === "existing" ? (
					<label className="flex flex-col gap-1 text-sm">
						<span className="sr-only">業務を選ぶ</span>
						<select
							className={fieldClass}
							value={selectedWorkId}
							onChange={(event) => onChangeSelectedWorkId(event.target.value)}
						>
							<option value="">業務を選ぶ</option>
							{works.map((work) => (
								<option key={work.workId} value={work.workId}>
									{work.workName}
								</option>
							))}
						</select>
					</label>
				) : (
					<label className="flex flex-col gap-1 text-sm">
						<span className="sr-only">業務の名前</span>
						<input
							type="text"
							className={fieldClass}
							placeholder="業務の名前"
							value={newWorkName}
							onChange={(event) => onChangeNewWorkName(event.target.value)}
						/>
					</label>
				)}
			</fieldset>
			<div className="flex flex-col gap-3">
				<div className="flex flex-wrap items-center justify-between gap-3">
					<label htmlFor="work-note-text" className="text-sm font-medium">
						メモ
					</label>
					{voiceRecording ? (
						<button
							type="button"
							onClick={onStopVoiceRecording}
							className="flex items-center gap-2 rounded-md bg-red-700 px-3 py-2 text-sm text-white"
						>
							<Square size={14} aria-hidden="true" />
							録音を止める
						</button>
					) : (
						<button
							type="button"
							onClick={onStartVoiceRecording}
							disabled={voiceTranscribing || voiceLimitReached}
							className="flex items-center gap-2 rounded-md border border-neutral-900 px-3 py-2 text-sm hover:bg-neutral-100 disabled:text-neutral-400"
						>
							<Mic size={16} aria-hidden="true" />
							音声で書く
						</button>
					)}
				</div>
				{voiceTranscribing ? <p role="status">文字に起こしています</p> : null}
				{voiceError ? (
					<div role="alert" className="text-sm text-red-700">
						{describeWorkNoteError(voiceError)}
					</div>
				) : null}
				<textarea
					id="work-note-text"
					rows={8}
					className={fieldClass}
					value={noteText}
					onChange={(event) => onChangeNoteText(event.target.value)}
				/>
				<p className="self-end text-xs text-neutral-600">
					{`${noteText.length} / 10,000 文字`}
				</p>
				{overLimit ? (
					<div role="alert" className="text-sm text-red-700">
						メモは 10,000 文字以内で書いてください
					</div>
				) : null}
			</div>
			{saveError ? (
				<div role="alert" className="text-sm text-red-700">
					{describeWorkNoteError(saveError)}
				</div>
			) : null}
			<div className="flex flex-wrap justify-end gap-3">
				<button
					type="button"
					onClick={onCancel}
					className="rounded-md border border-neutral-300 px-4 py-2 text-sm hover:bg-neutral-100"
				>
					戻る
				</button>
				<button
					type="button"
					onClick={onSave}
					disabled={!canSave || saving || overLimit}
					className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:bg-neutral-300"
				>
					保存
				</button>
			</div>
		</section>
	);
};
