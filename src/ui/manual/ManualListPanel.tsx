import { formatSkillDate } from "../skill/formatSkillDate";

export type ManualListReadingStatus = {
	currentVersionNumber: number;
	viewerReadAt: string | null;
};

export type ManualListItem = {
	manualId: string;
	workName: string;
	readingStatus?: ManualListReadingStatus | null;
};

export type ManualListPanelProperties = {
	items: ManualListItem[];
	selectedManualId: string | null;
	onSelect: (manualId: string) => void;
};

const readingLabel = (status: ManualListReadingStatus): string =>
	status.viewerReadAt === null
		? `版 ${status.currentVersionNumber}・未読`
		: `版 ${status.currentVersionNumber}・読了 ${formatSkillDate(status.viewerReadAt)}`;

export function ManualListPanel({
	items,
	selectedManualId,
	onSelect,
}: ManualListPanelProperties) {
	return (
		<nav aria-label="マニュアル一覧" className="flex flex-col gap-1">
			{items.map((item) => (
				<button
					aria-pressed={item.manualId === selectedManualId}
					className={`flex flex-col rounded px-3 py-2 text-left text-sm ${
						item.manualId === selectedManualId
							? "bg-black text-white"
							: "bg-white text-black hover:bg-neutral-100"
					}`}
					key={item.manualId}
					onClick={() => onSelect(item.manualId)}
					type="button"
				>
					<span>{item.workName}</span>
					{item.readingStatus ? (
						<span className="text-xs opacity-80">
							{readingLabel(item.readingStatus)}
						</span>
					) : null}
				</button>
			))}
		</nav>
	);
}
