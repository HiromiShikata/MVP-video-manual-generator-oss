import { useMemo, useState } from "react";
import { EmptyListLine, useEmptyStateFlag } from "../EmptyListLine";
import { framedTableWrapperClassName } from "../object-table/framedTableClasses";
import type { RecordingApiValue } from "./recordingApiClient";

type RecordingListPageProperties = {
	recordings: RecordingApiValue[];
	onSelectRecording?: (recordingId: string) => void;
};
const statusLabels = {
	recording: "録画中",
	saved: "保存済み",
	failed: "失敗",
} as const;
const statusClassNames = {
	recording: "border-neutral-300 bg-white text-neutral-950",
	saved: "border-neutral-300 bg-white text-neutral-700",
	failed: "border-neutral-950 bg-white text-neutral-950 font-bold",
} as const;
const localDate = (iso: string) =>
	new Intl.DateTimeFormat("sv-SE").format(new Date(iso));
const localTime = (iso: string) =>
	new Intl.DateTimeFormat("en-GB", {
		hour: "2-digit",
		minute: "2-digit",
		hour12: false,
	}).format(new Date(iso));
const splitLocalTime = (iso: string) => {
	const [hours, minutes] = localTime(iso).split(":");
	return (
		<>
			<span>{hours}</span>
			<span>:{minutes}</span>
		</>
	);
};
const formatMinutes = (seconds: number) => {
	const minutes = Math.ceil(Math.max(0, seconds) / 60);
	return `${Math.floor(minutes / 60)
		.toString()
		.padStart(2, "0")}:${(minutes % 60).toString().padStart(2, "0")}`;
};
const recordingSeconds = (recording: RecordingApiValue) =>
	recording.durationSeconds ??
	(Date.parse(recording.stoppedAt ?? new Date().toISOString()) -
		Date.parse(recording.startedAt)) /
		1000;

export function RecordingListPage({
	recordings,
	onSelectRecording,
}: RecordingListPageProperties) {
	const emptyStateEnabled = useEmptyStateFlag();
	const showsEmptyState = emptyStateEnabled && recordings.length === 0;
	const [startDate, setStartDate] = useState("");
	const [endDate, setEndDate] = useState("");
	const [recorder, setRecorder] = useState("すべて");
	const recorderNames = useMemo(
		() => [
			...new Set(
				recordings
					.map((item) => item.recorderDisplayName)
					.filter((name): name is string => name !== undefined),
			),
		],
		[recordings],
	);
	const visibleRecordings = useMemo(
		() =>
			recordings
				.filter((item) => {
					const date = localDate(item.startedAt);
					return (
						(!startDate || date >= startDate) &&
						(!endDate || date <= endDate) &&
						(recorder === "すべて" || item.recorderDisplayName === recorder)
					);
				})
				.sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt)),
		[endDate, recordings, recorder, startDate],
	);
	return (
		<div className="flex min-w-0 max-w-full flex-col gap-6">
			<h1 className="text-2xl font-semibold text-neutral-950">録画</h1>
			{recordings.length === 0 ? <EmptyListLine objectName="録画" /> : null}
			{!showsEmptyState ? (
				<div className="flex min-w-0 max-w-full flex-col items-stretch gap-3 text-sm text-neutral-600 sm:flex-row sm:items-center sm:gap-4">
					<label className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
						期間
						<input
							aria-label="期間"
							type="date"
							value={startDate}
							onChange={(event) => setStartDate(event.target.value)}
							className="h-9 min-w-0 max-w-full rounded-md border border-neutral-300 bg-white px-3 text-neutral-950"
						/>
						<span aria-hidden="true">〜</span>
						<input
							aria-label="期間"
							type="date"
							value={endDate}
							onChange={(event) => setEndDate(event.target.value)}
							className="h-9 min-w-0 max-w-full rounded-md border border-neutral-300 bg-white px-3 text-neutral-950"
						/>
					</label>
					<label className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
						録画した人
						<select
							aria-label="録画した人"
							value={recorder}
							onChange={(event) => setRecorder(event.target.value)}
							className="h-9 min-w-0 max-w-full rounded-md border border-neutral-300 bg-white px-3 text-neutral-950"
						>
							<option>すべて</option>
							{recorderNames.map((name) => (
								<option key={name}>{name}</option>
							))}
						</select>
					</label>
				</div>
			) : null}
			{!showsEmptyState ? (
				<div className={framedTableWrapperClassName}>
					<table className="block w-full min-w-0 text-left text-sm text-neutral-950 md:table md:min-w-[44rem]">
						<thead className="!hidden bg-neutral-50 text-xs text-neutral-500 md:!table-header-group">
							<tr>
								{[
									"日付",
									"録画した人",
									"開始",
									"終了",
									"長さ",
									"状態",
									"業務",
								].map((header) => (
									<th key={header} className="px-4 py-3 font-medium">
										{header}
									</th>
								))}
							</tr>
						</thead>
						<tbody className="block md:table-row-group">
							{visibleRecordings.map((recording) => (
								<tr
									key={recording.recordingId}
									className="block border-t border-neutral-200 md:table-row"
									tabIndex={onSelectRecording === undefined ? undefined : 0}
									onClick={() => onSelectRecording?.(recording.recordingId)}
									onKeyDown={(event) => {
										if (event.key === "Enter" || event.key === " ")
											onSelectRecording?.(recording.recordingId);
									}}
								>
									<td
										data-label="日付"
										className="block px-4 py-3 font-bold before:mr-4 before:font-normal before:text-neutral-500 before:content-[attr(data-label)] md:table-cell md:before:hidden"
									>
										<a
											aria-label={`${recording.recordingId} ${localDate(recording.startedAt)}`}
											href={`/recordings/${encodeURIComponent(recording.recordingId)}`}
											onClick={(event) => {
												event.stopPropagation();
												if (
													onSelectRecording === undefined ||
													event.button !== 0 ||
													event.ctrlKey ||
													event.metaKey ||
													event.shiftKey ||
													event.altKey
												)
													return;
												event.preventDefault();
												onSelectRecording(recording.recordingId);
											}}
										>
											{localDate(recording.startedAt)
												.slice(5)
												.replace("-", "/")}
										</a>
									</td>
									<td
										data-label="録画した人"
										className="flex justify-between gap-4 px-4 py-2 before:shrink-0 before:font-normal before:text-neutral-500 before:content-[attr(data-label)] md:table-cell md:px-4 md:py-3 md:before:hidden"
									>
										<span>
											{recording.recorderDisplayName ??
												recording.recorderUserId ??
												""}
										</span>
									</td>
									<td
										data-label="開始"
										className="flex justify-between gap-4 px-4 py-2 tabular-nums before:shrink-0 before:font-normal before:text-neutral-500 before:content-[attr(data-label)] md:table-cell md:px-4 md:py-3 md:before:hidden"
									>
										<span>{localTime(recording.startedAt)}</span>
									</td>
									<td
										data-label="終了"
										className="flex justify-between gap-4 px-4 py-2 tabular-nums before:shrink-0 before:font-normal before:text-neutral-500 before:content-[attr(data-label)] md:table-cell md:px-4 md:py-3 md:before:hidden"
									>
										<span>
											{recording.stoppedAt &&
											recording.durationSeconds !== null &&
											recording.durationSeconds !== undefined
												? splitLocalTime(recording.stoppedAt)
												: recording.stoppedAt
													? localTime(recording.stoppedAt)
													: "—"}
										</span>
									</td>
									<td
										data-label="長さ"
										className="flex justify-between gap-4 px-4 py-2 tabular-nums before:shrink-0 before:font-normal before:text-neutral-500 before:content-[attr(data-label)] md:table-cell md:px-4 md:py-3 md:before:hidden"
									>
										<span>{formatMinutes(recordingSeconds(recording))}</span>
									</td>
									<td
										data-label="状態"
										className="flex justify-between gap-4 px-4 py-2 before:shrink-0 before:font-normal before:text-neutral-500 before:content-[attr(data-label)] md:table-cell md:px-4 md:py-3 md:before:hidden"
									>
										<span
											className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs ${statusClassNames[recording.recordingStatus]}`}
										>
											{recording.recordingStatus === "recording" ? (
												<span
													aria-hidden="true"
													className="h-2 w-2 rounded-full bg-red-600"
												/>
											) : null}
											{recording.interrupted
												? "途中で終わった録画"
												: statusLabels[recording.recordingStatus]}
										</span>
									</td>
									<td
										data-label="業務"
										className="flex justify-between gap-4 px-4 py-2 tabular-nums before:shrink-0 before:font-normal before:text-neutral-500 before:content-[attr(data-label)] md:table-cell md:px-4 md:py-3 md:before:hidden"
									>
										<span>
											{recording.recordingStatus === "failed"
												? "—"
												: (recording.workOccurrenceCount ?? 0)}
										</span>
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			) : null}
		</div>
	);
}
