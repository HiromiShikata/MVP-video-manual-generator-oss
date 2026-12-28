import type { WorkSharingRequestRecordingClip } from "../../domain/WorkSharingRequestInbox";

export const formatRecordingOffset = (seconds: number): string => {
	const wholeSeconds = Math.floor(seconds);
	return `${Math.floor(wholeSeconds / 60)}:${String(wholeSeconds % 60).padStart(2, "0")}`;
};

export const WorkSharingRecordingClip = ({
	recordingId,
	startOffsetSeconds,
	endOffsetSeconds,
	hasRecordingVideo = false,
}: Omit<WorkSharingRequestRecordingClip, "hasRecordingVideo"> & {
	hasRecordingVideo?: boolean;
}) => {
	return (
		<li className="flex flex-col gap-1">
			{!hasRecordingVideo ? (
				<p className="text-sm text-neutral-600">この録画には動画がありません</p>
			) : (
				<video
					controls
					preload="metadata"
					src={`/api/recordings/${encodeURIComponent(recordingId)}/video`}
					onLoadedMetadata={(event) => {
						event.currentTarget.currentTime = startOffsetSeconds;
					}}
					onTimeUpdate={(event) => {
						if (event.currentTarget.currentTime >= endOffsetSeconds)
							event.currentTarget.pause();
					}}
					className="w-64 rounded-md bg-neutral-950"
				>
					<track kind="captions" label="日本語" />
				</video>
			)}
			<span className="text-xs text-neutral-500">
				{formatRecordingOffset(startOffsetSeconds)}–
				{formatRecordingOffset(endOffsetSeconds)}
			</span>
		</li>
	);
};
