import { SettingsPage } from "./SettingsPage";
export default { title: "Pages/SettingsPage", component: SettingsPage };
export const Default = {
	args: {
		displayName: "Alice",
		tenantName: "Tenant One",
		displayNameErrorCode: null,
		passwordErrorCode: null,
		tenantNameErrorCode: null,
		onSaveDisplayName: () => undefined,
		onSavePassword: () => undefined,
		onSaveTenantName: () => undefined,
		onSignOut: () => undefined,
	},
};
