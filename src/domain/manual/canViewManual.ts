import { canViewRecording } from "../permission/canViewRecording";
import type { Position } from "../position/Position";
import type { Role } from "../role/Role";
import type { User } from "../user/User";

export interface ManualVisibilityInput {
	viewer: User;
	manualTenantId: string;
	/**
	 * The distinct recorders of the recordings a manual is built from. Empty when the
	 * viewable-organization rule does not apply (the user-edit flag is off).
	 */
	sourceRecorders: User[];
	positions: Position[];
	roles: Role[];
}

export const canViewManual = ({
	viewer,
	manualTenantId,
	sourceRecorders,
	positions,
	roles,
}: ManualVisibilityInput): boolean =>
	viewer.accountStatus === "active" &&
	viewer.tenantId === manualTenantId &&
	sourceRecorders.every((recorder) =>
		canViewRecording({ viewer, recorder, positions, roles }),
	);
