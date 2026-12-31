import type { MouseEvent } from "react";
import { RecordingVideoPlayer } from "./RecordingVideoPlayer";
import type { RecordingApiValue } from "./recordingApiClient";

export type WorkOccurrence = {
	workOccurrenceId: string;
	title: string;
	startTime?: string;
	endTime?: string;
	startMinuteOfDay?: number;
	endMinuteOfDay?: number;
};

type RecordingDetailPageProperties = {
	recording: RecordingApiValue;
	date: string;
	person: string;
	workOccurrences?: WorkOccurrence[];
	videoSource?: string;
	videoUnavailable?: boolean;
	recordingPlayerEnabled?: boolean;
	dayStartMinuteOfDay?: number;
	dayEndMinuteOfDay?: number;
	onNavigateToList?: () => void;
};

export function RecordingDetailPage({
	recording,
	date,
	person,
	workOccurrences = [],
	videoSource,
	videoUnavailable = false,
	recordingPlayerEnabled = false,
	dayStartMinuteOfDay = 9 * 60,
	dayEndMinuteOfDay = 17 * 60,
	onNavigateToList,
}: RecordingDetailPageProperties) {
	const playableVideoSource =
		videoSource ??
		`/api/recordings/${encodeURIComponent(recording.recordingId)}/video`;
	const recordingStart = new Date(recording.startedAt);
	const recordingEnd =
		recording.stoppedAt === null
			? recordingStart
			: new Date(recording.stoppedAt);
	const occurrenceStart = workOccurrences.map(
		(item) => item.startMinuteOfDay ?? 9 * 60,
	);
	const occurrenceEnd = workOccurrences.map(
		(item) => item.endMinuteOfDay ?? 17 * 60,
	);
	const rangeStart = Math.min(
		dayStartMinuteOfDay,
		recordingStart.getHours() * 60 + recordingStart.getMinutes(),
		...occurrenceStart,
	);
	const rangeEnd = Math.max(
		dayEndMinuteOfDay,
		recordingEnd.getHours() * 60 + recordingEnd.getMinutes(),
		...occurrenceEnd,
	);
	const dayStart = Math.floor(rangeStart / 60) * 60;
	const dayEnd = Math.ceil(rangeEnd / 60) * 60;
	const daySpan = dayEnd - dayStart;
	const hourStep = Math.max(1, Math.ceil(daySpan / 60 / 8));
	const hourMarks = Array.from(
		{ length: Math.floor(daySpan / 60 / hourStep) + 1 },
		(_, index) => dayStart / 60 + index * hourStep,
	);
	if (hourMarks.at(-1) !== dayEnd / 60) hourMarks.push(dayEnd / 60);
	const lastHourMarkIndex = hourMarks.length - 1;
	const navigateToList =
		onNavigateToList ??
		(() => {
			window.history.pushState({}, "", "/recordings");
			window.dispatchEvent(new PopStateEvent("popstate"));
		});
	const handleListNavigation = (event: MouseEvent<HTMLAnchorElement>) => {
		if (
			event.button !== 0 ||
			event.metaKey ||
			event.ctrlKey ||
			event.shiftKey ||
			event.altKey
		)
			return;
		event.preventDefault();
		navigateToList();
	};
	return (
		<div className="flex min-w-0 max-w-full flex-col gap-4 p-6">
			<nav aria-label="パンくず" className="text-sm text-neutral-500">
				<a href="/recordings" onClick={handleListNavigation}>
					録画
				</a>{" "}
				&gt; <span>{date}</span> <span>{person}</span>
			</nav>
			{recording.interrupted ? <p>途中で終わった録画</p> : null}
			<div className="grid min-w-0 max-w-full gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
				<div className="flex min-w-0 flex-col gap-3">
					{videoUnavailable ? (
						<div className="flex aspect-video items-center justify-center overflow-hidden rounded-lg bg-neutral-950">
							<p className="text-sm text-white">この録画には動画がありません</p>
						</div>
					) : (
						<div className="flex aspect-video items-center justify-center overflow-hidden rounded-lg bg-neutral-950">
							{recordingPlayerEnabled ? (
								<RecordingVideoPlayer
									key={playableVideoSource}
									source={playableVideoSource}
									durationSeconds={recording.durationSeconds}
								/>
							) : (
								<video
									controls
									preload="metadata"
									src={playableVideoSource}
									className="h-full w-full object-contain"
								>
									<track kind="captions" label="日本語" />
								</video>
							)}
						</div>
					)}
					<section
						aria-label="タイムライン"
						className="flex min-w-0 flex-col gap-1"
					>
						<div className="flex justify-between text-xs font-medium text-neutral-500">
							{hourMarks.map((hour, index) => (
								<span
									key={hour}
									className={
										index === 0 ||
										index === lastHourMarkIndex ||
										index % 3 === 0
											? undefined
											: "hidden min-[640px]:inline"
									}
								>{`${hour.toString().padStart(2, "0")}:00`}</span>
							))}
						</div>
						<div className="relative h-10 min-w-0 rounded-md bg-neutral-100">
							{workOccurrences.flatMap((workOccurrence) => {
								if (
									workOccurrence.startMinuteOfDay === undefined ||
									workOccurrence.endMinuteOfDay === undefined
								)
									return [];
								const left =
									((workOccurrence.startMinuteOfDay - dayStart) / daySpan) *
									100;
								const width =
									((workOccurrence.endMinuteOfDay -
										workOccurrence.startMinuteOfDay) /
										daySpan) *
									100;
								return [
									<div
										key={workOccurrence.workOccurrenceId}
										className="absolute top-0 flex h-full min-w-0 items-center justify-center truncate border border-white bg-neutral-300 px-1 text-xs text-neutral-950"
										title={workOccurrence.title}
										style={{ left: `${left}%`, width: `${width}%` }}
									>
										<span
											className="block min-w-0 max-w-full truncate"
											title={workOccurrence.title}
										>
											{workOccurrence.title}
										</span>
									</div>,
								];
							})}
						</div>
					</section>
				</div>
				<section aria-label="業務" className="flex flex-col">
					<h2 className="mb-2 text-base font-semibold text-neutral-950">
						業務
					</h2>
					{workOccurrences.length === 0 ? null : (
						<ul className="divide-y divide-neutral-200 border-y border-neutral-200">
							{workOccurrences.map((workOccurrence) => (
								<li
									key={workOccurrence.workOccurrenceId}
									className="flex flex-col gap-1 py-3"
								>
									{workOccurrence.startTime && workOccurrence.endTime ? (
										<span className="text-xs text-neutral-500 tabular-nums">
											{`${workOccurrence.startTime}–${workOccurrence.endTime}`}
										</span>
									) : null}
									<span className="font-bold text-neutral-950">
										{workOccurrence.title}
									</span>
								</li>
							))}
						</ul>
					)}
				</section>
			</div>
		</div>
	);
}
