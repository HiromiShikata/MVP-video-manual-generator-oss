import { AppShell } from "./AppShell";

export default { title: "Pages/AppShell", component: AppShell };

export const Default = {
	args: {
		currentUser: {
			displayName: "Alice",
			tenantName: "Acme",
			organizationNames: [],
			positionNames: [],
			roleKind: "tenantAdministrator" as const,
			permissionCodes: [],
		},
		activeRoute: "requests",
		recordingControlSlot: null,
		children: "内容",
	},
};
