export type ManualListItem = {
	manualId: string;
	workName: string;
};

export type ManualListFailedItem = {
	workId: string;
	workName: string;
	message: string;
	generating: boolean;
};

export type ManualListPanelProperties = {
	failedItems?: ManualListFailedItem[];
	onRetry?: (workId: string) => void;
	items: ManualListItem[];
	selectedManualId: string | null;
	onSelect: (manualId: string) => void;
};

export function ManualListPanel({
	failedItems = [],
	onRetry = () => {},
	items,
	selectedManualId,
	onSelect,
}: ManualListPanelProperties) {
	return (
		<nav
			aria-label="マニュアル一覧"
			className="flex flex-col overflow-hidden rounded-md border border-neutral-200 bg-white"
		>
			{items.map((item) => (
				<button
					aria-pressed={item.manualId === selectedManualId}
					className={`border-b border-neutral-200 px-3 py-2 text-left text-sm last:border-b-0 ${
						item.manualId === selectedManualId
							? "border-l-4 border-l-neutral-950 bg-neutral-100 font-semibold text-neutral-950"
							: "bg-white text-black hover:bg-neutral-100"
					}`}
					key={item.manualId}
					onClick={() => onSelect(item.manualId)}
					type="button"
				>
					{item.workName}
				</button>
			))}
			<ManualCreationFailureList failedItems={failedItems} onRetry={onRetry} />
		</nav>
	);
}

export function ManualCreationFailureList({
	failedItems,
	onRetry,
}: {
	failedItems: ManualListFailedItem[];
	onRetry: (workId: string) => void;
}) {
	return (
		<>
			{failedItems.map((item) => (
				<section
					aria-label={item.workName}
					className="flex flex-col items-start gap-2 rounded border border-neutral-200 bg-white px-3 py-2 text-sm text-black"
					key={item.workId}
				>
					<span className="break-all">{item.workName}</span>
					<span className="rounded bg-red-50 px-2 text-xs text-red-700">
						作成に失敗
					</span>
					<p className="text-xs text-neutral-600">{item.message}</p>
					<button
						className="rounded border border-neutral-300 px-3 py-1 hover:bg-neutral-100 disabled:text-neutral-400"
						disabled={item.generating}
						onClick={() => onRetry(item.workId)}
						type="button"
					>
						{item.generating ? "作成中" : "もう一度作る"}
					</button>
				</section>
			))}
		</>
	);
}
