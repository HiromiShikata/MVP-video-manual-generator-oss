import { type Dispatch, type SetStateAction, useState } from "react";
import { userFacingErrorMessage } from "../app/userFacingErrorMessage";
import type { CurrentUser } from "../currentUser";
import { SettingsPage } from "./adapter/presentation/SettingsPage";
import { signOut } from "./adapter/repository/settingsApiClient";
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
	const [signOutErrorMessage, setSignOutErrorMessage] = useState<string>();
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
			signOutErrorMessage={signOutErrorMessage}
			onSignOut={async () => {
				setSignOutErrorMessage(undefined);
				try {
					await signOut();
					onUserUpdated(null);
				} catch (error) {
					console.error(error);
					setSignOutErrorMessage(
						userFacingErrorMessage(
							error,
							"ログアウトできませんでした。もう一度操作してください。",
						),
					);
				}
			}}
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
