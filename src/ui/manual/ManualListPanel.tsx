export type ManualListItem = {
	manualId: string;
	workName: string;
};

export type ManualListPanelProperties = {
	items: ManualListItem[];
	selectedManualId: string | null;
	onSelect: (manualId: string) => void;
};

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
					className={`rounded px-3 py-2 text-left text-sm ${
						item.manualId === selectedManualId
							? "bg-selected text-white"
							: "bg-white text-black hover:bg-neutral-100"
					}`}
					key={item.manualId}
					onClick={() => onSelect(item.manualId)}
					type="button"
				>
					{item.workName}
				</button>
			))}
		</nav>
	);
}
