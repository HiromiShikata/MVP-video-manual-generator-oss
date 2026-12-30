import type { User } from "../user/User";

export interface ManualVisibilityInput {
	viewer: User;
	manualTenantId: string;
}

export const canViewManual = ({
	viewer,
	manualTenantId,
}: ManualVisibilityInput): boolean =>
	viewer.accountStatus === "active" && viewer.tenantId === manualTenantId;
