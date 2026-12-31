import { describe, expect, it } from "vitest";
import type { Role } from "../role/Role";
import type {
	ManualDraftId,
	TenantId,
	UserId,
	WorkNoteId,
} from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";
import type { User } from "../user/User";
import { canViewManualDraft } from "./canViewManualDraft";
import type { ManualDraft } from "./ManualDraft";

const tenantId = "tenant-1" as TenantId;
const createdAt = "2026-12-31T00:00:00.000Z" as UtcIso8601;

const makeUser = (
	userId: string,
	roleIds: string[] = [],
	overrides: Partial<User> = {},
): User => ({
	userId: userId as UserId,
	tenantId,
	displayName: userId,
	loginEmail: `${userId}@example.com`,
	roleIds: roleIds as User["roleIds"],
	userOrganizationPositions: [],
	userOrganizations: [],
	accountStatus: "active",
	...overrides,
});

const sharerRole: Role = {
	roleId: "role-share" as Role["roleId"],
	roleKind: "tenantDefined",
	tenantId,
	roleName: "sharer",
	permissionCodes: ["shareKnowledge"],
};

const draft = (publishedAt: UtcIso8601 | null): ManualDraft => ({
	manualDraftId: "draft-1" as ManualDraftId,
	workId: "work-1",
	tenantId,
	createdByUserId: "author" as UserId,
	createdAt,
	publishedAt,
	prerequisites: [],
	steps: [
		{
			stepNumber: 1,
			stepTitle: "Open",
			stepBody: "Open it",
			citedWorkNoteIds: ["n1" as WorkNoteId],
		},
	],
	completionCriteria: ["Done"],
	status: "draft",
});

describe("canViewManualDraft", () => {
	it.each([
		{
			name: "the creator sees an unpublished draft",
			viewer: makeUser("author"),
			publishedAt: null,
			expected: true,
		},
		{
			name: "a sharer of the company sees an unpublished draft",
			viewer: makeUser("sharer", ["role-share"]),
			publishedAt: null,
			expected: true,
		},
		{
			name: "a member without shareKnowledge does not see an unpublished draft",
			viewer: makeUser("member"),
			publishedAt: null,
			expected: false,
		},
		{
			name: "a stopped creator does not see an unpublished draft",
			viewer: makeUser("author", [], { accountStatus: "stopped" }),
			publishedAt: null,
			expected: false,
		},
		{
			name: "a member of the company sees a published draft",
			viewer: makeUser("member"),
			publishedAt: createdAt,
			expected: true,
		},
		{
			name: "a user of another company does not see a published draft",
			viewer: makeUser("outsider", [], { tenantId: "tenant-2" as TenantId }),
			publishedAt: createdAt,
			expected: false,
		},
	])("$name", ({ viewer, publishedAt, expected }) => {
		expect(
			canViewManualDraft({
				viewer,
				draft: draft(publishedAt),
				roles: [sharerRole],
			}),
		).toBe(expected);
	});
});
