export type ManualPageHeadingProperties = {
	hasNoManuals: boolean;
};

export function ManualPageHeading({
	hasNoManuals,
}: ManualPageHeadingProperties) {
	return (
		<>
			<h1 className="text-2xl font-semibold text-neutral-950">マニュアル</h1>
			{hasNoManuals ? (
				<p className="text-sm text-neutral-600">マニュアルはまだありません</p>
			) : null}
		</>
	);
}
