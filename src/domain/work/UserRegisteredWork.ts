import type { TenantId } from "../shared/ids";

export interface UserRegisteredWork {
	workId: string;
	tenantId: TenantId;
	workName: string;
	workOrigin: "userRegistration";
}

export type UserRegisteredWorkCreationResult =
	| { status: "ok"; work: UserRegisteredWork }
	| { status: "error"; reason: "emptyWorkName" };

export const createUserRegisteredWork = (input: {
	workId: string;
	tenantId: TenantId;
	workName: string;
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
		},
	};
};
