import { Button } from "../../components/ui/button";
import { formatSkillDate } from "../skill/formatSkillDate";

export type ManualReadingControlProperties = {
	readAt: string | null;
	onMarkRead: () => void;
};

export function ManualReadingControl({
	readAt,
	onMarkRead,
}: ManualReadingControlProperties) {
	return (
		<div className="flex items-center gap-3 text-sm">
			{readAt === null ? (
				<span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-neutral-700">
					未読
				</span>
			) : (
				<span className="text-neutral-600">読了 {formatSkillDate(readAt)}</span>
			)}
			<Button onClick={onMarkRead} type="button">
				読み終えた
			</Button>
		</div>
	);
}
