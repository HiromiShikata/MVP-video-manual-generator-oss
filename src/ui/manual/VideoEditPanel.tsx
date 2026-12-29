import { useState } from "react";
import { Button } from "../../components/ui/button";
import type {
	VideoEditAction,
	VideoEditInstruction,
} from "../../domain/manual/VideoEditInstruction";
import { formatRecordingTime } from "./formatRecordingTime";
import {
	parseRecordingTime,
	parseVideoEditRange,
	videoEditRangeErrorMessage,
} from "./parseVideoEditRange";

export type VideoEditDraft = {
	editAction: VideoEditAction;
	startOffsetSeconds: number;
	endOffsetSeconds: number;
};

export type VideoEditPanelProperties = {
	draft: VideoEditDraft;
	recordingDurationSeconds: number | null;
	onRecordingLengthNeeded?: () => void;
	onDraftChange: (draft: VideoEditDraft) => void;
	onSubmit: (draft: VideoEditDraft) => void;
	appliedEdits: VideoEditInstruction[];
	manualVersionNumber: number;
};

const editActionLabel: Record<VideoEditAction, string> = {
	cut: "削除",
	blackout: "黒塗り",
};

export function VideoEditPanel({
	draft,
	recordingDurationSeconds,
	onRecordingLengthNeeded,
	onDraftChange,
	onSubmit,
	appliedEdits,
	manualVersionNumber,
}: VideoEditPanelProperties) {
	const [startText, setStartText] = useState(
		formatRecordingTime(draft.startOffsetSeconds),
	);
	const [endText, setEndText] = useState(
		formatRecordingTime(draft.endOffsetSeconds),
	);
	const [editAction, setEditAction] = useState<VideoEditAction>(
		draft.editAction,
	);
	const [rangeErrorMessage, setRangeErrorMessage] = useState<string | null>(
		null,
	);

	const onTimeChange = (
		text: string,
		setText: (text: string) => void,
		applyToDraft: (seconds: number) => VideoEditDraft,
	) => {
		setText(text);
		const seconds = parseRecordingTime(text);
		if (seconds !== null) onDraftChange(applyToDraft(seconds));
	};

	const submit = () => {
		const result = parseVideoEditRange({
			startText,
			endText,
			recordingDurationSeconds,
		});
		if (result.status === "error") {
			setRangeErrorMessage(
				videoEditRangeErrorMessage(result, recordingDurationSeconds),
			);
			return;
		}
		setRangeErrorMessage(null);
		onSubmit({
			editAction,
			startOffsetSeconds: result.startOffsetSeconds,
			endOffsetSeconds: result.endOffsetSeconds,
		});
	};

	return (
		<section className="flex flex-col gap-3">
			<h2 className="text-base font-semibold">動画の編集</h2>
			<div className="flex flex-wrap items-center gap-2">
				<input
					aria-label="開始"
					className="w-20 rounded-md border border-neutral-200 bg-white px-2 py-1.5 text-sm"
					inputMode="numeric"
					onFocus={() => onRecordingLengthNeeded?.()}
					onChange={(event) =>
						onTimeChange(event.target.value, setStartText, (seconds) => ({
							...draft,
							startOffsetSeconds: seconds,
						}))
					}
					placeholder="mm:ss"
					type="text"
					value={startText}
				/>
				<span className="text-sm">–</span>
				<input
					aria-label="終了"
					className="w-20 rounded-md border border-neutral-200 bg-white px-2 py-1.5 text-sm"
					inputMode="numeric"
					onFocus={() => onRecordingLengthNeeded?.()}
					onChange={(event) =>
						onTimeChange(event.target.value, setEndText, (seconds) => ({
							...draft,
							endOffsetSeconds: seconds,
						}))
					}
					placeholder="mm:ss"
					type="text"
					value={endText}
				/>
				<div className="flex rounded-md border border-neutral-200 bg-white p-0.5">
					{(Object.keys(editActionLabel) as VideoEditAction[]).map((action) => (
						<button
							aria-pressed={editAction === action}
							className={
								editAction === action
									? "rounded bg-neutral-200 px-3 py-1 text-sm font-semibold"
									: "rounded px-3 py-1 text-sm text-neutral-600"
							}
							key={action}
							onClick={() => {
								setEditAction(action);
								onDraftChange({ ...draft, editAction: action });
							}}
							type="button"
						>
							{editActionLabel[action]}
						</button>
					))}
				</div>
				<Button onClick={submit} type="button">
					指示する
				</Button>
			</div>
			{rangeErrorMessage !== null ? (
				<p className="text-sm text-red-700" role="alert">
					{rangeErrorMessage}
				</p>
			) : null}
			<ul className="flex flex-col gap-2 text-sm">
				{appliedEdits.map((edit) => (
					<li
						className="flex items-center justify-between gap-2"
						key={`${edit.editAction}-${edit.startOffsetSeconds}-${edit.endOffsetSeconds}`}
					>
						<span>
							{manualVersionNumber}版{" "}
							{formatRecordingTime(edit.startOffsetSeconds)}–
							{formatRecordingTime(edit.endOffsetSeconds)}{" "}
							{editActionLabel[edit.editAction]}
						</span>
						<span className="rounded border border-neutral-200 px-2 py-0.5 text-xs">
							{edit.appliedAt === null ? "未適用" : "適用済み"}
						</span>
					</li>
				))}
			</ul>
		</section>
	);
}
