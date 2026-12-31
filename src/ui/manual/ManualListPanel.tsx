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
	showReadingStatus?: boolean;
};

const readingLabel = (status: ManualListReadingStatus): string =>
	status.viewerReadAt === null
		? `版 ${status.currentVersionNumber}・未読`
		: `版 ${status.currentVersionNumber}・読了 ${formatSkillDate(status.viewerReadAt)}`;

const plainItemClass = (selected: boolean): string =>
	selected ? "bg-black text-white" : "bg-white text-black hover:bg-neutral-100";

const readingItemClass = (selected: boolean): string =>
	selected
		? "bg-[#dde7f3] text-[#163b65]"
		: "bg-white text-[#1f2937] hover:bg-[#e9eff6]";

export function ManualListPanel({
	items,
	selectedManualId,
	onSelect,
	showReadingStatus = false,
}: ManualListPanelProperties) {
	if (showReadingStatus && items.length === 0) return null;
	return (
		<nav
			aria-label="マニュアル一覧"
			className={
				showReadingStatus
					? "flex flex-col gap-1 rounded-lg border border-neutral-300 bg-white p-2"
					: "flex flex-col gap-1"
			}
		>
			{items.map((item) => {
				const selected = item.manualId === selectedManualId;
				if (!showReadingStatus)
					return (
						<button
							aria-pressed={selected}
							className={`rounded px-3 py-2 text-left text-sm ${plainItemClass(selected)}`}
							key={item.manualId}
							onClick={() => onSelect(item.manualId)}
							type="button"
						>
							{item.workName}
						</button>
					);
				return (
					<button
						aria-pressed={selected}
						className={`flex flex-col rounded px-3 py-2 text-left text-sm ${readingItemClass(selected)}`}
						key={item.manualId}
						onClick={() => onSelect(item.manualId)}
						type="button"
					>
						<span className="font-bold">{item.workName}</span>
						{item.readingStatus ? (
							<span
								className={`text-xs ${selected ? "opacity-80" : "text-[#596579]"}`}
							>
								{readingLabel(item.readingStatus)}
							</span>
						) : null}
					</button>
				);
			})}
		</nav>
	);
}
