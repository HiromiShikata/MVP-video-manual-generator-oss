import { describe, expect, it } from "vitest";
import type {
	ManualDraftId,
	TenantId,
	UserId,
	WorkNoteId,
} from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";
import type { User } from "../user/User";
import { canPublishManualDraft } from "./canPublishManualDraft";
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

describe("canPublishManualDraft", () => {
	it.each([
		{
			name: "the creator publishes an unpublished draft",
			viewer: makeUser("author"),
			publishedAt: null,
			expected: true,
		},
		{
			name: "a sharer of the company with shareKnowledge does not publish an unpublished draft of another user",
			viewer: makeUser("sharer", ["role-share"]),
			publishedAt: null,
			expected: false,
		},
		{
			name: "a member without shareKnowledge does not publish an unpublished draft",
			viewer: makeUser("member"),
			publishedAt: null,
			expected: false,
		},
		{
			name: "a stopped creator does not publish an unpublished draft",
			viewer: makeUser("author", [], { accountStatus: "stopped" }),
			publishedAt: null,
			expected: false,
		},
		{
			name: "the creator does not publish a draft already published",
			viewer: makeUser("author"),
			publishedAt: createdAt,
			expected: false,
		},
		{
			name: "a user of another company does not publish an unpublished draft",
			viewer: makeUser("author", [], { tenantId: "tenant-2" as TenantId }),
			publishedAt: null,
			expected: false,
		},
	])("$name", ({ viewer, publishedAt, expected }) => {
		expect(
			canPublishManualDraft({
				viewer,
				draft: draft(publishedAt),
			}),
		).toBe(expected);
	});
});
