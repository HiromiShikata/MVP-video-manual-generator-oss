import { canViewRecording } from "../permission/canViewRecording";
import type { Position } from "../position/Position";
import type { Role } from "../role/Role";
import type { TenantId, UserId, WorkNoteId } from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";
import type { User } from "../user/User";

export type WorkNoteInputKind = "text" | "voice";

export interface WorkNote {
	workNoteId: WorkNoteId;
	workId: string;
	tenantId: TenantId;
	authorUserId: UserId;
	inputKind: WorkNoteInputKind;
	noteText: string;
	createdAt: UtcIso8601;
}

export type WorkNoteCreationResult =
	| { status: "ok"; workNote: WorkNote }
	| { status: "error"; reason: "emptyNoteText" | "noteTextTooLong" };

export const WORK_NOTE_TEXT_MAX_LENGTH = 10000;

export const createWorkNote = (input: {
	workNoteId: WorkNoteId;
	workId: string;
	tenantId: TenantId;
	authorUserId: UserId;
	inputKind: WorkNoteInputKind;
	noteText: string;
	createdAt: UtcIso8601;
}): WorkNoteCreationResult => {
	const noteText = input.noteText.trim();
	if (noteText === "") return { status: "error", reason: "emptyNoteText" };
	if (Array.from(noteText).length > WORK_NOTE_TEXT_MAX_LENGTH)
		return { status: "error", reason: "noteTextTooLong" };
	return {
		status: "ok",
		workNote: {
			workNoteId: input.workNoteId,
			workId: input.workId,
			tenantId: input.tenantId,
			authorUserId: input.authorUserId,
			inputKind: input.inputKind,
			noteText,
			createdAt: input.createdAt,
		},
	};
};

export const canWriteWorkNote = (input: {
	user: User;
	roles: Role[];
}): boolean =>
	input.user.accountStatus === "active" &&
	input.roles.some(
		(role) =>
			((role.roleKind === "superUser" && role.tenantId === null) ||
				role.tenantId === input.user.tenantId) &&
			role.roleId !== undefined &&
			input.user.roleIds.includes(role.roleId) &&
			role.permissionCodes.includes("shareKnowledge"),
	);

export const canViewWorkNote = (input: {
	viewer: User;
	noteAuthor: User;
	positions: Position[];
	roles: Role[];
}): boolean =>
	canViewRecording({
		viewer: input.viewer,
		recorder: input.noteAuthor,
		positions: input.positions,
		roles: input.roles,
	});

export const selectVisibleWorkNotes = (input: {
	viewer: User;
	workNotes: WorkNote[];
	usersById: ReadonlyMap<UserId, User>;
	positions: Position[];
	roles: Role[];
}): WorkNote[] =>
	input.workNotes.filter((workNote) => {
		const noteAuthor = input.usersById.get(workNote.authorUserId);
		return (
			noteAuthor !== undefined &&
			workNote.tenantId === input.viewer.tenantId &&
			canViewWorkNote({
				viewer: input.viewer,
				noteAuthor,
				positions: input.positions,
				roles: input.roles,
			})
		);
	});
