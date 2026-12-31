import { describe, expect, it } from "vitest";
import type { InquiryId, TenantId, UserId } from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";
import type { User } from "../user/User";
import { canViewInquiry } from "./canViewInquiry";
import type { Inquiry } from "./Inquiry";

const tenantId = "tenant-1" as TenantId;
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

const inquiry: Inquiry = {
	inquiryId: "inquiry-1" as InquiryId,
	tenantId,
	inquiryText: "question",
	askedByUserId: "asker" as UserId,
	askedAt: createdAt,
	status: "aiDraftCreated",
};
const asker = makeUser("asker");

describe("canViewInquiry", () => {
	it.each([
		{ name: "the asker", viewer: makeUser("asker"), expected: true },
		{
			name: "another member of the company",
			viewer: makeUser("member"),
			expected: false,
		},
		{
			name: "a user of another company",
			viewer: makeUser("asker", "tenant-2" as TenantId),
			expected: false,
		},
	])("$name", ({ viewer, expected }) => {
		expect(
			canViewInquiry({
				viewer,
				inquiry,
				askedBy: asker,
				positions: [],
				roles: [],
			}),
		).toBe(expected);
	});
});
