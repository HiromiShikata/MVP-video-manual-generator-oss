import { SettingsPanel } from "./adapter/presentation/SettingsPanel";
import { useSettingsSecurity } from "./adapter/repository/useSettingsSecurity";
export function SettingsPage() {
	const security = useSettingsSecurity();
	return (
		<div>
			<h1 className="mb-6 text-2xl font-semibold">設定</h1>
			<SettingsPanel
				required={security.required}
				disabled={!security.enabled}
				users={security.users}
				errorMessage={security.errorMessage}
				onChange={(value) => void security.change(value)}
				onIssue={(userId) => void security.issue(userId)}
			/>
		</div>
	);
}
