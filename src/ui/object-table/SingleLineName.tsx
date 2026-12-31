export function SingleLineName({ name }: { name: string }) {
	return (
		<span
			className="block max-w-[10rem] truncate whitespace-nowrap md:max-w-xs"
			title={name}
		>
			{name}
		</span>
	);
}
