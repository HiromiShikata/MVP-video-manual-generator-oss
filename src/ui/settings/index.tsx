import type { Dispatch, SetStateAction } from "react";
import type { CurrentUser } from "../currentUser";
import { SettingsPage } from "./adapter/presentation/SettingsPage";
import { useSettings } from "./adapter/repository/useSettings";
export function SettingsPageContainer({
	onUserUpdated,
}: {
	onUserUpdated: Dispatch<SetStateAction<CurrentUser | null>>;
}) {
	const {
		settings,
		errors,
		updateDisplayName,
		updatePassword,
		updateTenantName,
	} = useSettings();
	return (
		<SettingsPage
			displayName={settings.displayName}
			tenantName={settings.tenantName}
			displayNameErrorCode={errors.displayName}
			passwordErrorCode={errors.password}
			tenantNameErrorCode={errors.tenantName}
			onSaveDisplayName={async (displayName) => {
				const result = await updateDisplayName(displayName);
				if (!result.ok) return;
				onUserUpdated((user) =>
					user === null ? null : { ...user, displayName },
				);
			}}
			onSavePassword={updatePassword}
			onSaveTenantName={async (tenantName) => {
				const result = await updateTenantName(tenantName);
				if (!result.ok) return;
				onUserUpdated((user) =>
					user === null ? null : { ...user, tenantName },
				);
			}}
		/>
	);
}
