import type { Position } from "../position/Position";
import type { Role } from "../role/Role";
import type { TenantId, UserId } from "../shared/ids";
import type { User } from "../user/User";
import { canViewWork } from "./canViewWork";

export interface UserRegisteredWork {
	workId: string;
	tenantId: TenantId;
	workName: string;
	workOrigin: "userRegistration";
	registeredByUserId: UserId;
}

export type UserRegisteredWorkCreationResult =
	| { status: "ok"; work: UserRegisteredWork }
	| { status: "error"; reason: "emptyWorkName" };

export const createUserRegisteredWork = (input: {
	workId: string;
	tenantId: TenantId;
	workName: string;
	registeredByUserId: UserId;
}): UserRegisteredWorkCreationResult => {
	const workName = input.workName.trim();
	if (workName === "") return { status: "error", reason: "emptyWorkName" };
	return {
		status: "ok",
		work: {
			workId: input.workId,
			tenantId: input.tenantId,
			workName,
			workOrigin: "userRegistration",
			registeredByUserId: input.registeredByUserId,
		},
	};
};

export const canViewUserRegisteredWork = (input: {
	viewer: User;
	work: UserRegisteredWork;
	registrant: User;
	positions: Position[];
	roles: Role[];
}): boolean =>
	input.work.tenantId === input.viewer.tenantId &&
	input.registrant.userId === input.work.registeredByUserId &&
	canViewWork({
		viewer: input.viewer,
		workRecorders: [input.registrant],
		positions: input.positions,
		roles: input.roles,
	});

export const selectVisibleUserRegisteredWorks = (input: {
	viewer: User;
	works: UserRegisteredWork[];
	usersById: ReadonlyMap<UserId, User>;
	positions: Position[];
	roles: Role[];
}): UserRegisteredWork[] =>
	input.works.filter((work) => {
		const registrant = input.usersById.get(work.registeredByUserId);
		return (
			registrant !== undefined &&
			canViewUserRegisteredWork({
				viewer: input.viewer,
				work,
				registrant,
				positions: input.positions,
				roles: input.roles,
			})
		);
	});
