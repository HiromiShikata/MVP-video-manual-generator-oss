import { describe, expect, it } from "vitest";
import type { Position } from "../position/Position";
import type { Role } from "../role/Role";
import type { TenantId, UserId, WorkNoteId } from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";
import type { User } from "../user/User";
import { canViewWorkNote, canWriteWorkNote, createWorkNote } from "./WorkNote";

const tenantId = "tenant-1" as TenantId;
const createdAt = "2026-12-31T00:00:00.000Z" as UtcIso8601;

const makeUser = (
	overrides: Partial<Omit<User, "userId">> & { userId: string },
): User => ({
	tenantId,
	displayName: "User",
	loginEmail: "user@example.com",
	roleIds: [],
	userOrganizationPositions: [],
	userOrganizations: [],
	accountStatus: "active",
	...overrides,
	userId: overrides.userId as UserId,
});

const shareRole: Role = {
	roleId: "role-share",
	roleKind: "tenantDefined",
	tenantId,
	roleName: "sharer",
	permissionCodes: ["shareKnowledge"],
};
const otherTenantShareRole: Role = {
	roleId: "role-other-tenant-share",
	roleKind: "tenantDefined",
	tenantId: "tenant-2" as TenantId,
	roleName: "other tenant sharer",
	permissionCodes: ["shareKnowledge"],
};
const viewOnlyRole: Role = {
	roleId: "role-view",
	roleKind: "tenantDefined",
	tenantId,
	roleName: "viewer",
	permissionCodes: [],
};
const tenantlessShareRole: Role = {
	roleId: "role-tenantless-share",
	roleKind: "tenantDefined",
	tenantId: null,
	roleName: "tenantless sharer",
	permissionCodes: ["shareKnowledge"],
};
const superUserRole: Role = {
	roleId: "role-super",
	roleKind: "superUser",
	tenantId: null,
	roleName: "SuperAdmin",
	permissionCodes: ["shareKnowledge"],
};
const positions: Position[] = [];

describe("createWorkNote", () => {
	it.each([
		{
			name: "text note",
			inputKind: "text" as const,
			noteText: "  Check the cable first  ",
			expected: "Check the cable first",
		},
		{
			name: "voice note after transcription",
			inputKind: "voice" as const,
			noteText: "Restart the device",
			expected: "Restart the device",
		},
	])(
		"$name is stored with trimmed text",
		({ inputKind, noteText, expected }) => {
			const result = createWorkNote({
				workNoteId: "note-1" as WorkNoteId,
				workId: "work-1",
				tenantId,
				authorUserId: "user-1" as UserId,
				inputKind,
				noteText,
				createdAt,
			});
			expect(result).toEqual({
				status: "ok",
				workNote: {
					workNoteId: "note-1",
					workId: "work-1",
					tenantId,
					authorUserId: "user-1",
					inputKind,
					noteText: expected,
					createdAt,
				},
			});
		},
	);

	it.each([
		{ name: "one character", noteText: "a", accepted: true },
		{ name: "10000 characters", noteText: "a".repeat(10000), accepted: true },
		{ name: "10001 characters", noteText: "a".repeat(10001), accepted: false },
		{
			name: "10000 Japanese characters",
			noteText: "あ".repeat(10000),
			accepted: true,
		},
		{
			name: "10001 Japanese characters",
			noteText: "あ".repeat(10001),
			accepted: false,
		},
	])("checks the length of $name after trimming", ({ noteText, accepted }) => {
		const result = createWorkNote({
			workNoteId: "note-1" as WorkNoteId,
			workId: "work-1",
			tenantId,
			authorUserId: "user-1" as UserId,
			inputKind: "text",
			noteText: ` ${noteText} `,
			createdAt,
		});
		if (accepted) {
			expect(result.status).toBe("ok");
		} else {
			expect(result).toEqual({ status: "error", reason: "noteTextTooLong" });
		}
	});

	it.each(["", "   ", "\n"])("rejects blank note text %j", (noteText) => {
		expect(
			createWorkNote({
				workNoteId: "note-1" as WorkNoteId,
				workId: "work-1",
				tenantId,
				authorUserId: "user-1" as UserId,
				inputKind: "text",
				noteText,
				createdAt,
			}),
		).toEqual({ status: "error", reason: "emptyNoteText" });
	});
});

describe("canWriteWorkNote", () => {
	it.each([
		{
			name: "active user with shareKnowledge",
			user: makeUser({ userId: "u1", roleIds: ["role-share"] }),
			expected: true,
		},
		{
			name: "active user without shareKnowledge",
			user: makeUser({ userId: "u2", roleIds: ["role-view"] }),
			expected: false,
		},
		{
			name: "stopped user with shareKnowledge",
			user: makeUser({
				userId: "u3",
				roleIds: ["role-share"],
				accountStatus: "stopped",
			}),
			expected: false,
		},
		{
			name: "user with no roles",
			user: makeUser({ userId: "u4" }),
			expected: false,
		},
		{
			name: "shareKnowledge on a tenant-less non-superUser role is rejected like canViewRecording rejects it",
			user: makeUser({ userId: "u6", roleIds: ["role-tenantless-share"] }),
			expected: false,
		},
		{
			name: "shareKnowledge on a tenant-less superUser role",
			user: makeUser({ userId: "u7", roleIds: ["role-super"] }),
			expected: true,
		},
		{
			name: "shareKnowledge from another tenant",
			user: makeUser({ userId: "u5", roleIds: ["role-other-tenant-share"] }),
			expected: false,
		},
	])("$name", ({ user, expected }) => {
		expect(
			canWriteWorkNote({
				user,
				roles: [
					shareRole,
					viewOnlyRole,
					otherTenantShareRole,
					tenantlessShareRole,
					superUserRole,
				],
			}),
		).toBe(expected);
	});
});

describe("canViewWorkNote", () => {
	const author = makeUser({ userId: "author" });
	it.each([
		{
			name: "author views own note",
			viewer: makeUser({ userId: "author" }),
			expected: true,
		},
		{
			name: "stopped viewer is denied",
			viewer: makeUser({ userId: "author", accountStatus: "stopped" }),
			expected: false,
		},
		{
			name: "unrelated user is denied",
			viewer: makeUser({ userId: "other" }),
			expected: false,
		},
	])("$name", ({ viewer, expected }) => {
		expect(
			canViewWorkNote({ viewer, noteAuthor: author, positions, roles: [] }),
		).toBe(expected);
	});
});
