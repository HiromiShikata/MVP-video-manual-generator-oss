import { canViewRecording } from "../permission/canViewRecording";
import type { Position } from "../position/Position";
import type { Role } from "../role/Role";
import type { User } from "../user/User";

export interface WorkVisibilityInput {
	viewer: User;
	workRecorders: User[];
	positions: Position[];
	roles: Role[];
}

export const canViewWork = ({
	viewer,
	workRecorders,
	positions,
	roles,
}: WorkVisibilityInput): boolean =>
	viewer.accountStatus === "active" &&
	workRecorders.some((recorder) =>
		canViewRecording({ viewer, recorder, positions, roles }),
	);
