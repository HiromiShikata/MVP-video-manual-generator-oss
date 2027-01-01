import { useCallback, useRef, useState } from "react";

export type WorkNoteVoiceRecorderState = {
	recording: boolean;
	error: Error | null;
	start: () => Promise<void>;
	stop: () => Promise<Blob | null>;
};

export const useWorkNoteVoiceRecorder = (): WorkNoteVoiceRecorderState => {
	const recorderRef = useRef<MediaRecorder | null>(null);
	const chunksRef = useRef<Blob[]>([]);
	const [recording, setRecording] = useState(false);
	const [error, setError] = useState<Error | null>(null);

	const start = useCallback(async () => {
		try {
			const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
			const recorder = new MediaRecorder(stream);
			chunksRef.current = [];
			recorder.ondataavailable = (event) => {
				if (event.data.size > 0) chunksRef.current.push(event.data);
			};
			recorder.start();
			recorderRef.current = recorder;
			setRecording(true);
			setError(null);
		} catch (cause) {
			setError(cause instanceof Error ? cause : new Error(String(cause)));
		}
	}, []);

	const stop = useCallback(
		() =>
			new Promise<Blob | null>((resolve) => {
				const recorder = recorderRef.current;
				if (recorder === null) {
					resolve(null);
					return;
				}
				recorder.onstop = () => {
					for (const track of recorder.stream.getTracks()) track.stop();
					const audio = new Blob(chunksRef.current, {
						type: recorder.mimeType,
					});
					chunksRef.current = [];
					recorderRef.current = null;
					setRecording(false);
					resolve(audio);
				};
				recorder.stop();
			}),
		[],
	);

	return { recording, error, start, stop };
};
