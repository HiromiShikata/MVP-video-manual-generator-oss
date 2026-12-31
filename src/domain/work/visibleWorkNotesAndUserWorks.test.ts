import { describe, expect, it } from "vitest";
import type { Role } from "../role/Role";
import type { TenantId, UserId, WorkNoteId } from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";
import type { User } from "../user/User";
import {
	selectVisibleUserRegisteredWorks,
	type UserRegisteredWork,
} from "./UserRegisteredWork";
import { selectVisibleWorkNotes, type WorkNote } from "./WorkNote";

const tenantId = "tenant-1" as TenantId;
const otherTenantId = "tenant-2" as TenantId;
const createdAt = "2026-12-31T00:00:00.000Z" as UtcIso8601;

const makeUser = (userId: string, tenant: TenantId = tenantId): User => ({
	userId: userId as UserId,
	tenantId: tenant,
	displayName: userId,
	loginEmail: `${userId}@example.com`,
	roleIds: [],
	userOrganizationPositions: [],
	userOrganizations: [],
	accountStatus: "active",
});

const viewer = makeUser("viewer");
const author = makeUser("author");
const outsiderSameTenant = makeUser("outsider");
const otherTenantAuthor = makeUser("other-author", otherTenantId);
const roles: Role[] = [];

const note = (
	id: string,
	authorUserId: UserId,
	noteTenant: TenantId = tenantId,
): WorkNote => ({
	workNoteId: id as WorkNoteId,
	workId: "work-1",
	tenantId: noteTenant,
	authorUserId,
	inputKind: "text",
	noteText: "tip",
	createdAt,
});

describe("selectVisibleWorkNotes", () => {
	it("returns only notes of the same company whose author the viewer may see", () => {
		const usersById = new Map([
			[viewer.userId, viewer],
			[author.userId, author],
			[otherTenantAuthor.userId, otherTenantAuthor],
		]);
		const visible = selectVisibleWorkNotes({
			viewer,
			workNotes: [
				note("own", viewer.userId),
				note("same-company-other-user", author.userId),
				note("other-company", otherTenantAuthor.userId, otherTenantId),
				note("unknown-author", "ghost" as UserId),
			],
			usersById,
			positions: [],
			roles,
		});
		expect(visible.map((workNote) => workNote.workNoteId)).toEqual(["own"]);
	});

	it("does not show another user's note when no rule grants it", () => {
		const usersById = new Map([
			[outsiderSameTenant.userId, outsiderSameTenant],
		]);
		expect(
			selectVisibleWorkNotes({
				viewer,
				workNotes: [note("theirs", outsiderSameTenant.userId)],
				usersById,
				positions: [],
				roles,
			}),
		).toEqual([]);
	});
});

describe("selectVisibleUserRegisteredWorks", () => {
	const work = (
		id: string,
		registeredByUserId: UserId,
		workTenant: TenantId = tenantId,
	): UserRegisteredWork => ({
		workId: id,
		tenantId: workTenant,
		workName: id,
		workOrigin: "userRegistration",
		registeredByUserId,
	});

	it("shows a work to its registrant and hides works of other people or companies", () => {
		const usersById = new Map([
			[viewer.userId, viewer],
			[outsiderSameTenant.userId, outsiderSameTenant],
			[otherTenantAuthor.userId, otherTenantAuthor],
		]);
		const visible = selectVisibleUserRegisteredWorks({
			viewer,
			works: [
				work("mine", viewer.userId),
				work("theirs", outsiderSameTenant.userId),
				work("other-company", otherTenantAuthor.userId, otherTenantId),
			],
			usersById,
			positions: [],
			roles,
		});
		expect(visible.map((item) => item.workId)).toEqual(["mine"]);
	});
});
