export type TenantExportButtonProps = {
	showExport: boolean;
	onExport: () => void;
};
export const TenantExportButton = ({
	showExport,
	onExport,
}: TenantExportButtonProps) =>
	showExport ? (
		<button type="button" onClick={onExport}>
			テナントデータをエクスポート
		</button>
	) : null;
