import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { RecordingListPage } from "./RecordingListPage";
import {
	type RecordingApiValue,
	recordingApiClient,
} from "./recordingApiClient";

export function RecordingListPageContainer({
	onSelectRecording,
}: {
	onSelectRecording?: (recordingId: string) => void;
}) {
	const [recordings, setRecordings] = useState<RecordingApiValue[]>([]);
	const [failed, setFailed] = useState(false);
	const [loading, setLoading] = useState(true);

	useEffect(() => {
		const loadRecordings = (refresh = false) => {
			if (refresh) flushSync(() => setLoading(true));
			else setLoading(true);
			void recordingApiClient
				.list()
				.then((response) => {
					setRecordings(response.recordings);
					setFailed(false);
				})
				.catch(() => setFailed(true))
				.finally(() => setLoading(false));
		};
		loadRecordings();
		const refresh = () => loadRecordings(true);
		window.addEventListener("recording-updated", refresh);
		return () => window.removeEventListener("recording-updated", refresh);
	}, []);

	if (failed) return <p role="alert">録画の一覧を読めませんでした</p>;
	if (loading && recordings.length === 0)
		return (
			<div className="p-6">
				<h1 className="text-xl font-semibold text-neutral-950">録画</h1>
				<p>読み込み中</p>
			</div>
		);
	return (
		<>
			{loading ? <p>読み込み中</p> : null}
			<RecordingListPage
				recordings={recordings}
				onSelectRecording={onSelectRecording}
			/>
		</>
	);
}
