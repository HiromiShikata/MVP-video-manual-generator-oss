import type { Position } from "../position/Position";
import type { Role } from "../role/Role";
import type { User } from "../user/User";
import { canViewWorkNote } from "../work/WorkNote";
import type { Inquiry } from "./Inquiry";

export const canViewInquiry = (input: {
	viewer: User;
	inquiry: Inquiry;
	askedBy: User;
	positions: Position[];
	roles: Role[];
}): boolean =>
	input.inquiry.tenantId === input.viewer.tenantId &&
	input.askedBy.userId === input.inquiry.askedByUserId &&
	canViewWorkNote({
		viewer: input.viewer,
		noteAuthor: input.askedBy,
		positions: input.positions,
		roles: input.roles,
	});
