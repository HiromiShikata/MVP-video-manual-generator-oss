import { describe, expect, it } from "vitest";
import type {
	InquiryId,
	InquiryReplyDraftId,
	ManualId,
	TenantId,
	UserId,
} from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";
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

	it.each([
		{
			name: "a person approves",
			approverKind: "person" as const,
			status: "ok",
		},
		{
			name: "AI tries to approve",
			approverKind: "ai" as const,
			status: "error",
		},
	])("$name", ({ approverKind, status }) => {
		const result = approveInquiryReplyDraft({
			draft: draftResult.draft,
			approverUserId: "user-2" as UserId,
			approverKind,
		});
		expect(result.status).toBe(status);
	});
});
