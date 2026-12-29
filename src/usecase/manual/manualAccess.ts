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
	const [manual, manualTenantId] = await Promise.all([
		manualLookup.findManualById({ manualId }),
		manualLookup.findManualTenantId({ manualId }),
	]);
	if (manual === null || manualTenantId === null) return "notFound";
	return canViewManual({ viewer, manualTenantId }) ? "ok" : "notAllowed";
};
