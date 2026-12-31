import type { MouseEvent } from "react";
import { useEffect, useState } from "react";
import { ApiRequestError, apiFetch } from "../app/apiFetch";
import { userFacingErrorMessage } from "../app/userFacingErrorMessage";
import { RecordingDetailPage } from "./RecordingDetailPage";
import {
	type RecordingApiSegment,
	type RecordingApiValue,
	type RecordingApiWorkOccurrence,
	recordingApiClient,
} from "./recordingApiClient";
export function RecordingDetailPageContainer({
	recordingId,
	onNavigateToList,
	recordingPlayerEnabled = false,
}: {
	recordingId: string;
	onNavigateToList?: () => void;
	recordingPlayerEnabled?: boolean;
}) {
	const [detail, setDetail] = useState<{
		recording: RecordingApiValue;
		segments: RecordingApiSegment[];
		workOccurrences: RecordingApiWorkOccurrence[];
	}>();
	const [videoSource, setVideoSource] = useState<string>();
	const [videoUnavailable, setVideoUnavailable] = useState(false);
	const [errorMessage, setErrorMessage] = useState<string>();
	useEffect(() => {
		let objectUrl: string | undefined;
		void recordingApiClient
			.detail(recordingId)
			.then(async (loadedDetail) => {
				setDetail({ ...loadedDetail, workOccurrences: [] });
				if (loadedDetail.recording.recordingStatus !== "saved") {
					setVideoUnavailable(true);
					return;
				}
				const videoResponsePromise = apiFetch(
					`/api/recordings/${encodeURIComponent(recordingId)}/video`,
				);
				const loadedOccurrences = await recordingApiClient
					.workOccurrences(recordingId)
					.catch(() => []);
				const workOccurrences = Array.isArray(loadedOccurrences)
					? loadedOccurrences
					: [];
				setDetail((currentDetail) =>
					currentDetail === undefined
						? currentDetail
						: { ...currentDetail, workOccurrences },
				);
				if (videoResponsePromise === null) return;
				const response = await videoResponsePromise;
				if (!response.ok) {
					if (response.status === 404) setVideoUnavailable(true);
					else setErrorMessage("録画の動画を読み込めませんでした");
					return;
				}
				if (!response.headers.get("content-type")?.startsWith("video/")) return;
				const blob = await response.blob();
				objectUrl = URL.createObjectURL(blob);
				setVideoSource(objectUrl);
			})
			.catch((error: unknown) =>
				setErrorMessage(
					error instanceof ApiRequestError && error.status === 404
						? "録画が見つかりません"
						: userFacingErrorMessage(error, "録画の詳細を読み込めませんでした"),
				),
			);
		return () => {
			if (objectUrl !== undefined) URL.revokeObjectURL(objectUrl);
		};
	}, [recordingId]);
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
	if (errorMessage)
		return (
			<p role="alert">
				{errorMessage}{" "}
				<a href="/recordings" onClick={handleListNavigation}>
					録画
				</a>
			</p>
		);
	if (detail === undefined) return null;
	return (
		<RecordingDetailPage
			recording={detail.recording}
			date={new Intl.DateTimeFormat("sv-SE").format(
				new Date(detail.recording.startedAt),
			)}
			person={
				detail.recording.recorderDisplayName ??
				detail.recording.recorderUserId ??
				""
			}
			onNavigateToList={onNavigateToList}
			workOccurrences={detail.workOccurrences.map((occurrence) => ({
				workOccurrenceId: `${occurrence.workId}:${occurrence.startOffsetSeconds}`,
				title: occurrence.workName,
				startTime: new Intl.DateTimeFormat("en-GB", {
					hour: "2-digit",
					minute: "2-digit",
					hour12: false,
				}).format(
					new Date(
						Date.parse(detail.recording.startedAt) +
							occurrence.startOffsetSeconds * 1000,
					),
				),
				endTime: new Intl.DateTimeFormat("en-GB", {
					hour: "2-digit",
					minute: "2-digit",
					hour12: false,
				}).format(
					new Date(
						Date.parse(detail.recording.startedAt) +
							occurrence.endOffsetSeconds * 1000,
					),
				),
				startMinuteOfDay:
					new Date(
						Date.parse(detail.recording.startedAt) +
							occurrence.startOffsetSeconds * 1000,
					).getHours() *
						60 +
					new Date(
						Date.parse(detail.recording.startedAt) +
							occurrence.startOffsetSeconds * 1000,
					).getMinutes(),
				endMinuteOfDay:
					new Date(
						Date.parse(detail.recording.startedAt) +
							occurrence.endOffsetSeconds * 1000,
					).getHours() *
						60 +
					new Date(
						Date.parse(detail.recording.startedAt) +
							occurrence.endOffsetSeconds * 1000,
					).getMinutes(),
			}))}
			videoSource={videoSource}
			videoUnavailable={videoUnavailable}
			recordingPlayerEnabled={recordingPlayerEnabled}
		/>
	);
}
