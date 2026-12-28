export type CurrentUser = {
	userId?: string;
	tenantId?: string;
	displayName: string;
	tenantName: string;
	organizationNames: string[];
	positionNames: string[];
	roleKind: "superUser" | "tenantAdministrator" | "tenantDefined";
	permissionCodes: string[];
};
