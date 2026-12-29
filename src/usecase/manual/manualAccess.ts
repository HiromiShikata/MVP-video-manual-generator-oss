import { canViewManual } from "../../domain/manual/canViewManual";
import type { ManualId } from "../../domain/shared/ids";
import type { UserDirectory } from "../../domain/usecase/ports";
import type { User } from "../../domain/user/User";
import { USER_EDIT_FEATURE_FLAG } from "../../featureFlags";
import type { ManualLookup } from "./manualPorts";

export type ManualAccessResult = "ok" | "notFound" | "notAllowed";

export type ManualAccessDependencies = {
	manualLookup: ManualLookup;
	userDirectory: UserDirectory;
};

export const checkManualAccess = async (
	deps: ManualAccessDependencies,
	viewer: User,
	manualId: ManualId,
	featureFlags: ReadonlySet<string>,
): Promise<ManualAccessResult> => {
	const [manual, manualTenantId] = await Promise.all([
		deps.manualLookup.findManualById({ manualId }),
		deps.manualLookup.findManualTenantId({ manualId }),
	]);
	if (manual === null || manualTenantId === null) return "notFound";
	if (!featureFlags.has(USER_EDIT_FEATURE_FLAG))
		return canViewManual({
			viewer,
			manualTenantId,
			sourceRecorders: [],
			positions: [],
			roles: [],
		})
			? "ok"
			: "notAllowed";
	const recorderUserIds =
		await deps.manualLookup.listManualSourceRecorderUserIds({ manualId });
	const [recorders, positions, tenantRoles, superUserRoles] = await Promise.all(
		[
			Promise.all(
				recorderUserIds.map((recorderUserId) =>
					deps.userDirectory.findUserById(recorderUserId),
				),
			),
			deps.userDirectory.listPositionsByTenantId(viewer.tenantId),
			deps.userDirectory.listRolesByTenantId(viewer.tenantId),
			deps.userDirectory.listSuperUserRoles(),
		],
	);
	const existingRecorders = recorders.filter((recorder) => recorder !== null);
	if (existingRecorders.length !== recorders.length) return "notAllowed";
	return canViewManual({
		viewer,
		manualTenantId,
		sourceRecorders: existingRecorders,
		positions,
		roles: [...tenantRoles, ...superUserRoles],
	})
		? "ok"
		: "notAllowed";
};
