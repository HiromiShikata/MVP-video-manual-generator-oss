export function SingleLineName({ name }: { name: string }) {
	return (
		<span className="block max-w-xs truncate whitespace-nowrap" title={name}>
			{name}
		</span>
	);
}
