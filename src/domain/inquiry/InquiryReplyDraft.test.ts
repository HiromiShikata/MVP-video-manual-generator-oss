import { describe, expect, it } from "vitest";
import type { Role } from "../role/Role";
import type {
	InquiryId,
	InquiryReplyDraftId,
	ManualId,
	RoleId,
	TenantId,
	UserId,
} from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";
import type { User } from "../user/User";
import type { Inquiry } from "./Inquiry";
import type { InquiryReplyDraftManualStep } from "./InquiryReplyDraft";
import {
	approveInquiryReplyDraft,
	createAiInquiryReplyDraft,
	createPersonInquiryReplyDraft,
} from "./InquiryReplyDraftRules";

const tenantId = "tenant-1" as TenantId;
const createdAt = "2026-12-31T00:00:00.000Z" as UtcIso8601;
const inquiry: Inquiry = {
	inquiryId: "inquiry-1" as InquiryId,
	tenantId,
	inquiryText: "How do I save the file?",
	askedByUserId: "user-1" as UserId,
	askedAt: createdAt,
	status: "needsPersonReply",
};

const step = (
	manualId: string,
	manualVersionNumber: number,
	stepNumber: number,
	tenantId: string = "tenant-1",
): InquiryReplyDraftManualStep => ({
	tenantId: tenantId as TenantId,
	manualId: manualId as ManualId,
	manualVersionNumber,
	stepNumber,
});

const published = [step("manual-1", 1, 1), step("manual-1", 1, 2)];

const aiInput = {
	inquiryReplyDraftId: "reply-1" as InquiryReplyDraftId,
	inquiry,
	replyText: "  Follow step 2.  ",
	createdAt,
	publishedManualSteps: published,
};

describe("createAiInquiryReplyDraft", () => {
	it("creates a draft that cites a published step", () => {
		const result = createAiInquiryReplyDraft({
			...aiInput,
			citedManualSteps: [step("manual-1", 1, 2)],
		});
		expect(result).toMatchObject({
			status: "aiDraftCreated",
			draft: {
				author: { kind: "ai" },
				replyText: "Follow step 2.",
				approvedByUserId: null,
			},
			inquiry: { status: "aiDraftCreated" },
		});
	});

	it("rejects a blank AI reply", () => {
		expect(
			createAiInquiryReplyDraft({
				...aiInput,
				replyText: " ",
				citedManualSteps: [step("manual-1", 1, 1)],
			}),
		).toEqual({ status: "error", reason: "emptyReplyText" });
	});

	it.each([
		{ name: "no cited step", cited: [], reason: "noManualEvidence" },
		{
			name: "cited step is not in a published version",
			cited: [step("manual-1", 2, 1)],
			reason: "citationNotPublished",
		},
		{
			name: "one of several citations is unpublished",
			cited: [step("manual-1", 1, 1), step("manual-1", 1, 9)],
			reason: "citationNotPublished",
		},
	])("hands the inquiry to a person when $name", ({ cited, reason }) => {
		expect(
			createAiInquiryReplyDraft({ ...aiInput, citedManualSteps: cited }),
		).toMatchObject({
			status: "needsPersonReply",
			reason,
			inquiry: { status: "needsPersonReply" },
		});
	});
});

it.each([
	{
		name: "cited step belongs to another tenant",
		cited: [step("manual-1", 1, 1, "tenant-2")],
		published: [step("manual-1", 1, 1, "tenant-2")],
		reason: "citationFromOtherTenant",
	},
	{
		name: "same ids published for another tenant only",
		cited: [step("manual-1", 1, 1)],
		published: [step("manual-1", 1, 1, "tenant-2")],
		reason: "citationNotPublished",
	},
])(
	"hands to a person when $name",
	({ cited, published: publishedSteps, reason }) => {
		expect(
			createAiInquiryReplyDraft({
				...aiInput,
				citedManualSteps: cited,
				publishedManualSteps: publishedSteps,
			}),
		).toMatchObject({ status: "needsPersonReply", reason });
	},
);

describe("createPersonInquiryReplyDraft", () => {
	it("accepts a reply without citations", () => {
		expect(
			createPersonInquiryReplyDraft({
				inquiryReplyDraftId: "reply-2" as InquiryReplyDraftId,
				inquiry,
				personUserId: "user-1" as UserId,
				replyText: "I will check and answer.",
				createdAt,
			}),
		).toMatchObject({
			status: "ok",
			draft: {
				author: { kind: "person", userId: "user-1" },
				citedManualSteps: [],
			},
		});
	});

	it("rejects a blank reply", () => {
		expect(
			createPersonInquiryReplyDraft({
				inquiryReplyDraftId: "reply-2" as InquiryReplyDraftId,
				inquiry,
				personUserId: "user-1" as UserId,
				replyText: " ",
				createdAt,
			}),
		).toEqual({ status: "error", reason: "emptyReplyText" });
	});
});

describe("approveInquiryReplyDraft", () => {
	const draftResult = createAiInquiryReplyDraft({
		...aiInput,
		citedManualSteps: [step("manual-1", 1, 1)],
	});
	if (draftResult.status !== "aiDraftCreated")
		throw new Error("fixture must create a draft");

	const sharerRole: Role = {
		roleId: "role-share",
		roleKind: "tenantDefined",
		tenantId,
		roleName: "sharer",
		permissionCodes: ["shareKnowledge"],
	};
	const makeUser = (
		userId: string,
		roleIds: string[],
		userTenantId = tenantId,
	): User => ({
		userId: userId as UserId,
		tenantId: userTenantId,
		displayName: userId,
		loginEmail: `${userId}@example.com`,
		roleIds: roleIds as RoleId[],
		userOrganizationPositions: [],
		userOrganizations: [],
		accountStatus: "active",
	});

	it.each([
		{
			name: "a sharer of the same company approves",
			approver: {
				kind: "person" as const,
				user: makeUser("user-2", ["role-share"]),
			},
			status: "ok",
			reason: undefined,
		},
		{
			name: "a member without shareKnowledge is refused",
			approver: { kind: "person" as const, user: makeUser("user-3", []) },
			status: "error",
			reason: "approverNotAuthorized",
		},
		{
			name: "a sharer of another company is refused",
			approver: {
				kind: "person" as const,
				user: makeUser("user-4", ["role-share"], "tenant-2" as TenantId),
			},
			status: "error",
			reason: "approverNotAuthorized",
		},
		{
			name: "AI tries to approve",
			approver: { kind: "ai" as const },
			status: "error",
			reason: "aiCannotApprove",
		},
	])("$name", ({ approver, status, reason }) => {
		const result = approveInquiryReplyDraft({
			draft: draftResult.draft,
			approver,
			roles: [sharerRole],
		});
		expect(result.status).toBe(status);
		if (result.status === "error") expect(result.reason).toBe(reason);
		if (result.status === "ok")
			expect(result.draft.approvedByUserId).toBe("user-2");
	});
});
