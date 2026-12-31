import { cn } from "../../../../lib/utils";
import type { WorkSharingRequestInboxItem } from "../../domain/WorkSharingRequestInbox";
import {
	type DateDisplayZone,
	formatMinutesAsHoursAndMinutes,
	formatMonthDay,
	workSharingRequestStatusLabels,
} from "./format";

export interface WorkSharingRequestListItemProps {
	item: WorkSharingRequestInboxItem;
	selected: boolean;
	unread: boolean;
	onSelect: (workSharingRequestId: string) => void;
	dateDisplayZone?: DateDisplayZone;
}

export const WorkSharingRequestListItem = ({
	item,
	selected,
	unread,
	onSelect,
	dateDisplayZone = "utc",
}: WorkSharingRequestListItemProps) => (
	<button
		type="button"
		aria-pressed={selected}
		onClick={() => onSelect(item.workSharingRequestId)}
		className={cn(
			"flex w-full flex-col gap-2 border-b border-neutral-200 px-4 py-3 text-left",
			selected ? "bg-neutral-100 border-l-4 border-l-neutral-950" : "bg-white",
		)}
	>
		<span className="flex items-center justify-between text-xs text-neutral-500">
			<span className="flex items-center gap-2 font-medium text-neutral-950">
				{unread ? (
					<span
						role="img"
						aria-label="未読"
						className="inline-block h-2 w-2 rounded-full bg-neutral-950"
					/>
				) : null}
				AI
			</span>
			<span>{formatMonthDay(item.deliveredAt, dateDisplayZone)}</span>
		</span>
		<span className="text-sm font-bold text-neutral-950">{item.title}</span>
		<span className="flex gap-2">
			<span className="rounded-md border border-neutral-300 px-2 py-0.5 text-xs text-neutral-700">
				見込み {formatMinutesAsHoursAndMinutes(item.estimatedRequiredMinutes)}
			</span>
			<span className="rounded-md border border-neutral-300 px-2 py-0.5 text-xs text-neutral-700">
				{workSharingRequestStatusLabels[item.requestStatus]}
			</span>
		</span>
	</button>
);
