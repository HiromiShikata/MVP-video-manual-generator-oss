import { canViewManual } from "../../domain/manual/canViewManual";
import type { ManualId } from "../../domain/shared/ids";
import type { User } from "../../domain/user/User";
import type { ManualLookup } from "./manualPorts";

export type ManualAccessResult = "ok" | "notFound" | "notAllowed";

export const checkManualAccess = async (
	manualLookup: ManualLookup,
	viewer: User,
	manualId: ManualId,
): Promise<ManualAccessResult> => {
	const manual = await manualLookup.findManualById({ manualId });
	if (manual === null) return "notFound";
	const manualTenantId = await manualLookup.findManualTenantId({ manualId });
	if (manualTenantId === null) return "notFound";
	return canViewManual({ viewer, manualTenantId }) ? "ok" : "notAllowed";
};
