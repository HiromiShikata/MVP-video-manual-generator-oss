import { useEffect, useRef, useState } from "react";
import { frameIntervalMillisecondsFor } from "../../domain/recording/recordingEncoding";
import { ApiRequestError } from "../app/apiFetch";
import { userFacingErrorMessage } from "../app/userFacingErrorMessage";
import { RecordingControl } from "./RecordingControl";
import {
	RecordingUploadRejectedError,
	recordingApiClient,
} from "./recordingApiClient";
import { recordingChunkStore } from "./recordingChunkStore";
import { useRecordingSession } from "./useRecordingSession";

type OpenRecording = { recordingId: string; startedAtIso: string };

const stopOpenRecording = async (recordingId: string) => {
	const detail = await recordingApiClient.detail(recordingId);
	const durationSeconds = detail.segments.reduce(
		(total, segment) => total + (segment.durationSeconds ?? 0),
		0,
	);
	await recordingApiClient.stop(
		recordingId,
		detail.segments.length,
		durationSeconds > 0 ? durationSeconds : undefined,
	);
	window.dispatchEvent(new Event("recording-updated"));
};

export function RecordingControlContainer({
	currentUserId,
	stepScenesEnabled = false,
}: {
	currentUserId?: string;
	stepScenesEnabled?: boolean;
}) {
	const [startedAtIso, setStartedAtIso] = useState<string>();
	const [openRecording, setOpenRecording] = useState<OpenRecording>();
	const [elapsedSeconds, setElapsedSeconds] = useState(0);
	const [errorMessage, setErrorMessage] = useState<string>();
	const [saving, setSaving] = useState(false);
	const discardedRecoveryIdsReference = useRef(new Set<string>());
	const session = useRecordingSession({
		frameIntervalMilliseconds: frameIntervalMillisecondsFor(stepScenesEnabled),
		startRecording: recordingApiClient.start,
		uploadSegment: async (
			recordingId,
			sequenceNumber,
			bytes,
			durationSeconds,
		) => {
			await recordingApiClient.uploadSegment(
				recordingId,
				sequenceNumber,
				bytes,
				durationSeconds,
			);
		},
		uploadAudioSegment: async (recordingId, sequenceNumber, bytes) => {
			await recordingApiClient.uploadAudioSegment(
				recordingId,
				sequenceNumber,
				bytes,
			);
		},
		uploadFrame: async (recordingId, offsetSeconds, bytes) => {
			await recordingApiClient.uploadFrame(recordingId, offsetSeconds, bytes);
		},
		stopRecording: async (recordingId, segmentCount, options) => {
			if (options === undefined)
				await recordingApiClient.stop(recordingId, segmentCount);
			else
				await recordingApiClient.stop(
					recordingId,
					segmentCount,
					undefined,
					options,
				);
			window.dispatchEvent(new Event("recording-updated"));
		},
	});
	useEffect(() => {
		if (currentUserId === undefined) return;
		let active = true;
		recordingApiClient
			.list()
			.then(({ recordings }) => {
				if (!active) return;
				const open = recordings.find(
					(recording) =>
						recording.recordingStatus === "recording" &&
						recording.recorderUserId === currentUserId &&
						!discardedRecoveryIdsReference.current.has(recording.recordingId),
				);
				setOpenRecording(
					open === undefined
						? undefined
						: { recordingId: open.recordingId, startedAtIso: open.startedAt },
				);
			})
			.catch((error: unknown) => {
				if (!active) return;
				setErrorMessage(
					userFacingErrorMessage(error, "録画の状態を確認できませんでした"),
				);
			});
		return () => {
			active = false;
		};
	}, [currentUserId]);
	useEffect(() => {
		if (
			currentUserId === undefined ||
			recordingChunkStore.listRecordingIds === undefined ||
			typeof navigator.locks === "undefined"
		)
			return;
		let active = true;
		void recordingChunkStore
			.listRecordingIds()
			.then(async (recordingIds) => {
				for (const recordingId of recordingIds) {
					if (!active) return;
					try {
						await navigator.locks.request(
							`recording-${recordingId}`,
							{ ifAvailable: true },
							async (lock) => {
								if (lock === null) return;
								const chunks =
									await recordingChunkStore.listChunks(recordingId);
								if (!active) return;
								const videoSegments = new Map<number, typeof chunks>();
								const audioSegments = new Map<number, typeof chunks>();
								for (const chunk of chunks) {
									const segmentSequenceNumber =
										chunk.segmentSequenceNumber ?? chunk.sequence;
									const segments =
										chunk.kind === "audio" ? audioSegments : videoSegments;
									const segment = segments.get(segmentSequenceNumber) ?? [];
									segment.push(chunk);
									segments.set(segmentSequenceNumber, segment);
								}
								const concatenateChunks = async (segment: typeof chunks) => {
									const chunksBytes = await Promise.all(
										[...segment]
											.sort((left, right) => left.sequence - right.sequence)
											.map(
												async (chunk) =>
													new Uint8Array(await chunk.data.arrayBuffer()),
											),
									);
									const bytes = new Uint8Array(
										chunksBytes.reduce(
											(total, chunk) => total + chunk.length,
											0,
										),
									);
									let offset = 0;
									for (const chunk of chunksBytes) {
										bytes.set(chunk, offset);
										offset += chunk.length;
									}
									return bytes;
								};
								for (const [segmentSequenceNumber, segment] of [
									...videoSegments,
								].sort(([left], [right]) => left - right)) {
									const bytes = await concatenateChunks(segment);
									if (!active) return;
									const durationSeconds = Math.max(
										0,
										...segment.map((chunk) => chunk.durationSeconds ?? 0),
									);
									if (durationSeconds > 0)
										await recordingApiClient.uploadSegment(
											recordingId,
											segmentSequenceNumber,
											bytes,
											durationSeconds,
										);
									else
										await recordingApiClient.uploadSegment(
											recordingId,
											segmentSequenceNumber,
											bytes,
										);
								}
								for (const [segmentSequenceNumber, segment] of [
									...audioSegments,
								].sort(([left], [right]) => left - right)) {
									const bytes = await concatenateChunks(segment);
									if (!active) return;
									await recordingApiClient.uploadAudioSegment(
										recordingId,
										segmentSequenceNumber,
										bytes,
									);
								}
								if (!active) return;
								await recordingApiClient.stop(
									recordingId,
									videoSegments.size,
									undefined,
									{
										interrupted: true,
										hasCapturedChunk: chunks.length > 0,
									},
								);
								if (!active) return;
								await recordingChunkStore.deleteRecording(recordingId);
								discardedRecoveryIdsReference.current.add(recordingId);
								setOpenRecording((current) =>
									current?.recordingId === recordingId ? undefined : current,
								);
							},
						);
					} catch (error) {
						if (error instanceof RecordingUploadRejectedError) {
							if (error.status === 403 || error.status === 404) continue;
							if (error.status !== 409) throw error;
						} else throw error;
						discardedRecoveryIdsReference.current.add(recordingId);
						if (!active) return;
						await recordingChunkStore.deleteRecording(recordingId);
						setStartedAtIso(undefined);
						setOpenRecording((current) =>
							current?.recordingId === recordingId ? undefined : current,
						);
						setErrorMessage(undefined);
					}
				}
				window.dispatchEvent(new Event("recording-updated"));
			})
			.catch((error: unknown) =>
				setErrorMessage(
					userFacingErrorMessage(error, "録画の復旧に失敗しました"),
				),
			);
		return () => {
			active = false;
		};
	}, [currentUserId]);
	const isRecording =
		session.status === "recording" || openRecording !== undefined;
	const recordingStartedAtIso = startedAtIso ?? openRecording?.startedAtIso;
	useEffect(() => {
		if (!isRecording || recordingStartedAtIso === undefined) return;
		const update = () =>
			setElapsedSeconds(
				Math.max(0, (Date.now() - Date.parse(recordingStartedAtIso)) / 1000),
			);
		update();
		const timer = setInterval(update, 1000);
		return () => clearInterval(timer);
	}, [isRecording, recordingStartedAtIso]);
	const start = async () => {
		setErrorMessage(undefined);
		try {
			await session.start();
			setStartedAtIso(new Date().toISOString());
			setElapsedSeconds(0);
			window.dispatchEvent(new Event("recording-updated"));
		} catch (error) {
			setErrorMessage(
				userFacingErrorMessage(error, "録画を開始できませんでした"),
			);
		}
	};
	const stop = async () => {
		setErrorMessage(undefined);
		setSaving(true);
		try {
			if (session.status === "recording") await session.stop();
			else if (openRecording !== undefined)
				await stopOpenRecording(openRecording.recordingId);
			setOpenRecording(undefined);
			setStartedAtIso(undefined);
			setElapsedSeconds(0);
			await recordingApiClient.list();
			window.dispatchEvent(new Event("recording-updated"));
		} catch (error) {
			if (error instanceof ApiRequestError && error.status === 409) {
				setOpenRecording(undefined);
				setStartedAtIso(undefined);
				setElapsedSeconds(0);
				setErrorMessage("録画が短すぎたため保存できませんでした");
			} else
				setErrorMessage(
					userFacingErrorMessage(error, "録画を保存できませんでした"),
				);
		} finally {
			setSaving(false);
		}
	};
	return (
		<div className="flex items-center gap-2">
			<RecordingControl
				status={saving ? "idle" : isRecording ? "recording" : session.status}
				saving={saving}
				startedAtIso={recordingStartedAtIso}
				elapsedSeconds={elapsedSeconds}
				microphoneOn={session.status === "recording"}
				onStart={() => void start()}
				onStop={() => void stop()}
			/>
			{errorMessage ? <span role="alert">{errorMessage}</span> : null}
		</div>
	);
}
