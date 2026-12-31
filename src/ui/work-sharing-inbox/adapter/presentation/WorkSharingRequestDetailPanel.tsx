import { MessageSquare, Mic, Send } from "lucide-react";
import { Button } from "../../../../components/ui/button";
import { formatWorkingTimeSharePercent } from "../../../work-list/formatWorkListValues";
import type { WorkSharingRequestDetail } from "../../domain/WorkSharingRequestInbox";
import {
	type DateDisplayZone,
	formatMinutesAsHoursAndMinutes,
	formatUtcDateTime,
} from "./format";
import { WorkSharingRecordingClip } from "./WorkSharingRecordingClip";

export interface WorkSharingRequestDetailPanelProps {
	detail: WorkSharingRequestDetail;
	replyText: string;
	onReplyTextChange: (replyText: string) => void;
	onStartVoiceSharing: (workSharingRequestId: string) => void;
	onStartChatSharing: (workSharingRequestId: string) => void;
	onSendReply: (workSharingRequestId: string, replyText: string) => void;
	dateDisplayZone?: DateDisplayZone;
}

const statisticCellClass = "flex flex-col gap-1 px-4 py-3";
const statisticLabelClass = "text-xs text-neutral-500";
const statisticValueClass = "text-sm font-bold text-neutral-950";

export const WorkSharingRequestDetailPanel = ({
	detail,
	replyText,
	onReplyTextChange,
	onStartVoiceSharing,
	onStartChatSharing,
	onSendReply,
	dateDisplayZone = "utc",
}: WorkSharingRequestDetailPanelProps) => {
	const statistics = detail.workStatistics;
	return (
		<section className="flex min-w-0 flex-col gap-5 p-6">
			<h2 className="text-xl font-bold text-neutral-950">{detail.title}</h2>
			<div className="flex items-center justify-between text-sm text-neutral-500">
				<span>AI</span>
				<span>{formatUtcDateTime(detail.deliveredAt, dateDisplayZone)}</span>
			</div>
			<dl className="grid grid-cols-2 divide-x divide-y divide-neutral-200 rounded-md border border-neutral-200 bg-neutral-50 sm:grid-cols-4 sm:divide-y-0">
				<div className={statisticCellClass}>
					<dt className={statisticLabelClass}>1日の回数</dt>
					<dd className={statisticValueClass}>
						{statistics
							? `${statistics.dailyOperationCount.toFixed(1)}回`
							: "—"}
					</dd>
				</div>
				<div className={statisticCellClass}>
					<dt className={statisticLabelClass}>1日の時間</dt>
					<dd className={statisticValueClass}>
						{statistics
							? formatMinutesAsHoursAndMinutes(
									Math.round(statistics.dailyMinutes),
								)
							: "—"}
					</dd>
				</div>
				<div className={statisticCellClass}>
					<dt className={statisticLabelClass}>作業時間に占める割合</dt>
					<dd className={statisticValueClass}>
						{statistics
							? formatWorkingTimeSharePercent(statistics.shareOfWorkPercent)
							: "—"}
					</dd>
				</div>
				<div className={statisticCellClass}>
					<dt className={statisticLabelClass}>見込み</dt>
					<dd className={statisticValueClass}>
						{formatMinutesAsHoursAndMinutes(detail.estimatedRequiredMinutes)}
					</dd>
				</div>
			</dl>
			<p className="whitespace-pre-line text-base leading-relaxed text-neutral-900">
				{detail.requestText}
			</p>
			<ul className="flex gap-3">
				{detail.recordingClips.map((clip) => (
					<WorkSharingRecordingClip
						key={`${clip.recordingId}-${clip.startOffsetSeconds}`}
						{...clip}
					/>
				))}
			</ul>
			{detail.requestStatus === "shared" ? (
				<div className="flex flex-wrap gap-3">
					{detail.sharedSharingMode === "voice" ? (
						<Button
							variant="default"
							onClick={() => onStartVoiceSharing(detail.workSharingRequestId)}
						>
							<Mic aria-hidden="true" className="h-4 w-4" />
							話して共有する
						</Button>
					) : detail.sharedSharingMode === "chat" ? (
						<Button
							variant="default"
							onClick={() => onStartChatSharing(detail.workSharingRequestId)}
						>
							<MessageSquare aria-hidden="true" className="h-4 w-4" />
							チャットで共有する
						</Button>
					) : null}
				</div>
			) : (
				<div className="flex flex-wrap gap-3">
					<Button
						variant="default"
						onClick={() => onStartVoiceSharing(detail.workSharingRequestId)}
					>
						<Mic aria-hidden="true" className="h-4 w-4" />
						話して共有する
					</Button>
					<Button
						variant="outline"
						onClick={() => onStartChatSharing(detail.workSharingRequestId)}
					>
						<MessageSquare aria-hidden="true" className="h-4 w-4" />
						チャットで共有する
					</Button>
				</div>
			)}
			<form
				className="flex min-w-0 gap-2"
				onSubmit={(event) => {
					event.preventDefault();
					onSendReply(detail.workSharingRequestId, replyText);
				}}
			>
				<input
					aria-label="返信"
					placeholder="返信"
					value={replyText}
					onChange={(event) => onReplyTextChange(event.target.value)}
					className="h-10 min-w-0 flex-1 rounded-md border border-neutral-300 bg-white px-3 text-sm text-neutral-950 placeholder:text-neutral-400"
				/>
				<Button type="submit" variant="default" size="icon" aria-label="送信">
					<Send aria-hidden="true" className="h-4 w-4" />
				</Button>
			</form>
		</section>
	);
};
