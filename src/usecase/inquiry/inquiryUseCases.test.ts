import { describe, expect, it } from "vitest";
import type { Inquiry } from "../../domain/inquiry/Inquiry";
import type {
	InquiryReplyDraft,
	InquiryReplyDraftManualStep,
} from "../../domain/inquiry/InquiryReplyDraft";
import type {
	InquiryId,
	InquiryReplyDraftId,
	ManualId,
	RecordingId,
	TenantId,
	UserId,
} from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import {
	InMemoryInquiryRepository,
	InMemoryManualStore,
	InMemoryUsageCountRepository,
	makeDependencies,
	makeUser,
	otherTenantId,
	ScriptedInquiryReplyDraftWriter,
	shareRoleId,
	tenantId,
} from "./inquiryTestDoubles";
import {
	inquiryCreate,
	inquiryGet,
	inquiryList,
	inquiryPersonReplyDraftCreate,
	inquiryReplyDraftApprove,
	inquiryReplyDraftCreate,
} from "./inquiryUseCases";

const now = "2026-12-31T01:00:00.000Z" as UtcIso8601;
const alice = makeUser({ userId: "alice", roleIds: [] });
const aliceWithShare = makeUser({ userId: "alice", roleIds: [shareRoleId] });
const bob = makeUser({
	userId: "bob",
	userOrganizationPositions: [],
	userOrganizations: [],
});
const carol = makeUser({
	userId: "carol",
	tenantId: otherTenantId,
});

const inquiryOf = (
	overrides: Partial<Omit<Inquiry, "inquiryId">> & { inquiryId: string },
): Inquiry => ({
	tenantId,
	inquiryText: "How do I close the register?",
	askedByUserId: "alice" as UserId,
	askedAt: now,
	status: "needsPersonReply",
	...overrides,
	inquiryId: overrides.inquiryId as InquiryId,
});

const addPublishedManual = async (
	store: InMemoryManualStore,
	input: {
		manualId: string;
		manualVersionNumber: number;
		tenant?: TenantId;
		artifactKinds?: ("video" | "document")[];
		steps: string[];
	},
) => {
	store.versions.push({
		manualId: input.manualId as ManualId,
		manualVersionNumber: input.manualVersionNumber,
		createdAt: now,
		artifactKinds: input.artifactKinds ?? ["document"],
		tenantId: input.tenant ?? tenantId,
	});
	store.names.set(input.manualId as ManualId, `Manual ${input.manualId}`);
	await store.saveManualDocument({
		manualId: input.manualId as ManualId,
		manualVersionNumber: input.manualVersionNumber,
		document: {
			manualId: input.manualId as ManualId,
			manualVersionNumber: input.manualVersionNumber,
			prerequisites: [],
			completionCriteria: "The register shows a closed status.",
			steps: input.steps.map((instruction, index) => ({
				stepNumber: index + 1,
				instruction,
				sceneRecordingId: "recording-1" as RecordingId,
				sceneRecordingOffsetSeconds: 0,
			})),
		},
	});
};

describe("inquiryList", () => {
	it("lists only inquiries of the viewer's tenant that the viewer can see, and pages them", async () => {
		const repository = new InMemoryInquiryRepository();
		repository.inquiries.set("i1", inquiryOf({ inquiryId: "i1" }));
		repository.inquiries.set("i2", inquiryOf({ inquiryId: "i2" }));
		repository.inquiries.set(
			"i3",
			inquiryOf({ inquiryId: "i3", askedByUserId: "bob" as UserId }),
		);
		repository.inquiries.set(
			"i4",
			inquiryOf({
				inquiryId: "i4",
				tenantId: otherTenantId,
				askedByUserId: "carol" as UserId,
			}),
		);
		const { dependencies } = makeDependencies({
			inquiryRepository: repository,
			users: [alice, bob, carol],
		});
		const firstPage = await inquiryList(dependencies, {
			viewer: alice,
			limit: 1,
			offset: 0,
		});
		expect(firstPage.total).toBe(2);
		expect(firstPage.inquiries).toHaveLength(1);
		const secondPage = await inquiryList(dependencies, {
			viewer: alice,
			limit: 1,
			offset: 1,
		});
		expect(secondPage.inquiries).toHaveLength(1);
		expect(
			[...firstPage.inquiries, ...secondPage.inquiries]
				.map((i) => i.inquiryId)
				.sort(),
		).toEqual(["i1", "i2"]);
	});

	it("hides an inquiry from a viewer in a different organization without a higher position", async () => {
		const repository = new InMemoryInquiryRepository();
		repository.inquiries.set(
			"i3",
			inquiryOf({ inquiryId: "i3", askedByUserId: "bob" as UserId }),
		);
		const { dependencies } = makeDependencies({
			inquiryRepository: repository,
			users: [alice, bob],
		});
		const result = await inquiryList(dependencies, {
			viewer: alice,
			limit: 20,
			offset: 0,
		});
		expect(result.total).toBe(0);
	});
});

describe("inquiryCreate", () => {
	it.each([
		{ label: "an empty text", inquiryText: "   ", status: "emptyInquiryText" },
		{
			label: "a text longer than the maximum",
			inquiryText: "x".repeat(2001),
			status: "inquiryTextTooLong",
		},
	])("rejects $label", async ({ inquiryText, status }) => {
		const { dependencies } = makeDependencies({ users: [alice] });
		const result = await inquiryCreate(dependencies, {
			viewer: alice,
			inquiryText,
		});
		expect(result.status).toBe(status);
	});

	it("saves the inquiry as waiting for a person's reply", async () => {
		const { dependencies, inquiryRepository } = makeDependencies({
			users: [alice],
			ids: ["i-new"],
		});
		const result = await inquiryCreate(dependencies, {
			viewer: alice,
			inquiryText: "  How do I close the register?  ",
		});
		expect(result.status).toBe("created");
		const saved = inquiryRepository.inquiries.get("i-new");
		expect(saved).toEqual({
			inquiryId: "i-new",
			tenantId,
			inquiryText: "How do I close the register?",
			askedByUserId: "alice",
			askedAt: now,
			status: "needsPersonReply",
		});
	});
});

describe("inquiryGet", () => {
	it("returns notFound for an inquiry of another tenant", async () => {
		const repository = new InMemoryInquiryRepository();
		repository.inquiries.set(
			"i4",
			inquiryOf({
				inquiryId: "i4",
				tenantId: otherTenantId,
				askedByUserId: "carol" as UserId,
			}),
		);
		const { dependencies } = makeDependencies({
			inquiryRepository: repository,
			users: [alice, carol],
		});
		expect(
			await inquiryGet(dependencies, {
				viewer: alice,
				inquiryId: "i4" as InquiryId,
			}),
		).toEqual({ status: "notFound" });
	});
});

describe("inquiryReplyDraftCreate", () => {
	it("returns needsPersonReply without calling the writer or counting when no manual is published", async () => {
		const repository = new InMemoryInquiryRepository();
		repository.inquiries.set("i1", inquiryOf({ inquiryId: "i1" }));
		const writer = new ScriptedInquiryReplyDraftWriter({
			hasEvidence: true,
			replyText: "x",
			citedManualSteps: [],
		});
		const usage = new InMemoryUsageCountRepository();
		const { dependencies } = makeDependencies({
			inquiryRepository: repository,
			users: [alice],
			writer,
			usageCountRepository: usage,
		});
		const result = await inquiryReplyDraftCreate(dependencies, {
			viewer: alice,
			inquiryId: "i1" as InquiryId,
		});
		expect(result.status).toBe("needsPersonReply");
		expect(writer.calls).toBe(0);
		expect(usage.counts.size).toBe(0);
		expect(repository.inquiries.get("i1")?.status).toBe("needsPersonReply");
	});

	it("returns needsPersonReply when the writer finds no evidence", async () => {
		const repository = new InMemoryInquiryRepository();
		repository.inquiries.set("i1", inquiryOf({ inquiryId: "i1" }));
		const manualStore = new InMemoryManualStore();
		await addPublishedManual(manualStore, {
			manualId: "m1",
			manualVersionNumber: 1,
			steps: ["Open the menu."],
		});
		const writer = new ScriptedInquiryReplyDraftWriter({ hasEvidence: false });
		const { dependencies } = makeDependencies({
			inquiryRepository: repository,
			users: [alice],
			manualStore,
			writer,
		});
		const result = await inquiryReplyDraftCreate(dependencies, {
			viewer: alice,
			inquiryId: "i1" as InquiryId,
		});
		expect(result.status).toBe("needsPersonReply");
		expect(writer.calls).toBe(1);
		expect(repository.drafts.size).toBe(0);
	});

	it("returns limitReached with the next usable time when the daily limit is reached", async () => {
		const repository = new InMemoryInquiryRepository();
		repository.inquiries.set("i1", inquiryOf({ inquiryId: "i1" }));
		const manualStore = new InMemoryManualStore();
		await addPublishedManual(manualStore, {
			manualId: "m1",
			manualVersionNumber: 1,
			steps: ["Open the menu."],
		});
		const usage = new InMemoryUsageCountRepository();
		await usage.saveUsageCount({
			userId: "alice" as UserId,
			usageDayJst: "2026-12-31",
			countedOperationCount: 10,
			dailyLimit: 10,
		});
		const writer = new ScriptedInquiryReplyDraftWriter({ hasEvidence: false });
		const { dependencies } = makeDependencies({
			inquiryRepository: repository,
			users: [alice],
			manualStore,
			usageCountRepository: usage,
			writer,
		});
		const result = await inquiryReplyDraftCreate(dependencies, {
			viewer: alice,
			inquiryId: "i1" as InquiryId,
		});
		expect(result).toEqual({
			status: "limitReached",
			availableAt: "2026-12-31T15:00:00.000Z",
		});
		expect(writer.calls).toBe(0);
	});

	it.each([
		{
			label: "a citation of a step that was not given to the writer",
			output: {
				hasEvidence: true as const,
				replyText: "Press the key.",
				citedManualSteps: [
					{ manualId: "m1" as ManualId, manualVersionNumber: 1, stepNumber: 9 },
				],
			},
			reason: "citationNotProvided",
		},
		{
			label: "a citation of a manual of another tenant's version",
			output: {
				hasEvidence: true as const,
				replyText: "Press the key.",
				citedManualSteps: [
					{
						manualId: "other" as ManualId,
						manualVersionNumber: 1,
						stepNumber: 1,
					},
				],
			},
			reason: "citationNotProvided",
		},
		{
			label: "an empty reply text",
			output: {
				hasEvidence: true as const,
				replyText: "  ",
				citedManualSteps: [
					{ manualId: "m1" as ManualId, manualVersionNumber: 1, stepNumber: 1 },
				],
			},
			reason: "emptyReplyText",
		},
	])(
		"rejects the AI output with $label and saves no draft",
		async ({ output, reason }) => {
			const repository = new InMemoryInquiryRepository();
			repository.inquiries.set("i1", inquiryOf({ inquiryId: "i1" }));
			const manualStore = new InMemoryManualStore();
			await addPublishedManual(manualStore, {
				manualId: "m1",
				manualVersionNumber: 1,
				steps: ["Open the menu."],
			});
			await addPublishedManual(manualStore, {
				manualId: "other",
				manualVersionNumber: 1,
				tenant: otherTenantId,
				steps: ["Other tenant step."],
			});
			const { dependencies } = makeDependencies({
				inquiryRepository: repository,
				users: [alice],
				manualStore,
				writer: new ScriptedInquiryReplyDraftWriter(output),
			});
			const result = await inquiryReplyDraftCreate(dependencies, {
				viewer: alice,
				inquiryId: "i1" as InquiryId,
			});
			expect(result).toEqual({ status: "aiOutputRejected", reason });
			expect(repository.drafts.size).toBe(0);
			expect(repository.inquiries.get("i1")?.status).toBe("needsPersonReply");
		},
	);

	it("saves an AI draft that cites only given steps and marks the inquiry as a draft created", async () => {
		const repository = new InMemoryInquiryRepository();
		repository.inquiries.set("i1", inquiryOf({ inquiryId: "i1" }));
		const manualStore = new InMemoryManualStore();
		await addPublishedManual(manualStore, {
			manualId: "m1",
			manualVersionNumber: 2,
			steps: ["Open the menu.", "Press close."],
		});
		await addPublishedManual(manualStore, {
			manualId: "draft-only",
			manualVersionNumber: 1,
			artifactKinds: ["video"],
			steps: ["Not a document."],
		});
		const { dependencies } = makeDependencies({
			inquiryRepository: repository,
			users: [alice],
			manualStore,
			ids: ["draft-1"],
			writer: new ScriptedInquiryReplyDraftWriter({
				hasEvidence: true,
				replyText: "Press close after the last step.",
				citedManualSteps: [
					{ manualId: "m1" as ManualId, manualVersionNumber: 2, stepNumber: 2 },
				],
			}),
		});
		const result = await inquiryReplyDraftCreate(dependencies, {
			viewer: alice,
			inquiryId: "i1" as InquiryId,
		});
		expect(result.status).toBe("created");
		const draft = repository.drafts.get("draft-1") as InquiryReplyDraft;
		expect(draft.author).toEqual({ kind: "ai" });
		expect(draft.approvedByUserId).toBeNull();
		expect(draft.citedManualSteps).toEqual([
			{ tenantId, manualId: "m1", manualVersionNumber: 2, stepNumber: 2 },
		]);
		expect(repository.inquiries.get("i1")?.status).toBe("aiDraftCreated");
	});

	it("returns notFound for an inquiry the viewer cannot see", async () => {
		const repository = new InMemoryInquiryRepository();
		repository.inquiries.set(
			"i3",
			inquiryOf({ inquiryId: "i3", askedByUserId: "bob" as UserId }),
		);
		const { dependencies } = makeDependencies({
			inquiryRepository: repository,
			users: [alice, bob],
		});
		expect(
			await inquiryReplyDraftCreate(dependencies, {
				viewer: alice,
				inquiryId: "i3" as InquiryId,
			}),
		).toEqual({ status: "notFound" });
	});
});

describe("inquiryPersonReplyDraftCreate", () => {
	it("saves a reply written by the person without calling the writer or counting", async () => {
		const repository = new InMemoryInquiryRepository();
		repository.inquiries.set("i1", inquiryOf({ inquiryId: "i1" }));
		const writer = new ScriptedInquiryReplyDraftWriter({ hasEvidence: false });
		const usage = new InMemoryUsageCountRepository();
		const { dependencies } = makeDependencies({
			inquiryRepository: repository,
			users: [alice],
			writer,
			usageCountRepository: usage,
			ids: ["person-draft-1"],
		});
		const result = await inquiryPersonReplyDraftCreate(dependencies, {
			viewer: alice,
			inquiryId: "i1" as InquiryId,
			replyText: "  Please call the front desk.  ",
		});
		expect(result.status).toBe("created");
		expect(repository.drafts.get("person-draft-1")).toEqual({
			inquiryReplyDraftId: "person-draft-1",
			inquiryId: "i1",
			tenantId,
			author: { kind: "person", userId: "alice" },
			replyText: "Please call the front desk.",
			createdAt: now,
			citedManualSteps: [],
			approvedByUserId: null,
		});
		expect(writer.calls).toBe(0);
		expect(usage.counts.size).toBe(0);
		expect(repository.inquiries.get("i1")?.status).toBe("needsPersonReply");
	});

	it("rejects an empty reply written by the person", async () => {
		const repository = new InMemoryInquiryRepository();
		repository.inquiries.set("i1", inquiryOf({ inquiryId: "i1" }));
		const { dependencies } = makeDependencies({
			inquiryRepository: repository,
			users: [alice],
		});
		expect(
			await inquiryPersonReplyDraftCreate(dependencies, {
				viewer: alice,
				inquiryId: "i1" as InquiryId,
				replyText: " ",
			}),
		).toEqual({ status: "emptyReplyText" });
		expect(repository.drafts.size).toBe(0);
	});
});

describe("inquiryReplyDraftApprove", () => {
	const seedDraft = (
		repository: InMemoryInquiryRepository,
		approvedByUserId: UserId | null = null,
		citedManualSteps: InquiryReplyDraftManualStep[] = [
			{
				tenantId,
				manualId: "m1" as ManualId,
				manualVersionNumber: 1,
				stepNumber: 1,
			},
		],
	) => {
		repository.inquiries.set(
			"i1",
			inquiryOf({ inquiryId: "i1", status: "aiDraftCreated" }),
		);
		repository.drafts.set("d1", {
			inquiryReplyDraftId: "d1" as InquiryReplyDraftId,
			inquiryId: "i1" as InquiryId,
			tenantId,
			author: { kind: "ai" },
			replyText: "Press close.",
			createdAt: now,
			citedManualSteps,
			approvedByUserId,
		});
	};

	it("refuses to approve an AI draft that cites no manual step", async () => {
		const repository = new InMemoryInquiryRepository();
		seedDraft(repository, null, []);
		const { dependencies } = makeDependencies({
			inquiryRepository: repository,
			users: [aliceWithShare],
		});
		expect(
			await inquiryReplyDraftApprove(dependencies, {
				viewer: aliceWithShare,
				inquiryReplyDraftId: "d1" as InquiryReplyDraftId,
			}),
		).toEqual({ status: "noEvidence" });
		expect(repository.drafts.get("d1")?.approvedByUserId).toBeNull();
	});

	it("forbids approval by a viewer without shareKnowledge", async () => {
		const repository = new InMemoryInquiryRepository();
		seedDraft(repository);
		const { dependencies } = makeDependencies({
			inquiryRepository: repository,
			users: [alice],
		});
		expect(
			await inquiryReplyDraftApprove(dependencies, {
				viewer: alice,
				inquiryReplyDraftId: "d1" as InquiryReplyDraftId,
			}),
		).toEqual({ status: "forbidden" });
		expect(repository.drafts.get("d1")?.approvedByUserId).toBeNull();
	});

	it("approves the draft as the person and marks the inquiry replyApproved", async () => {
		const repository = new InMemoryInquiryRepository();
		seedDraft(repository);
		const { dependencies } = makeDependencies({
			inquiryRepository: repository,
			users: [aliceWithShare],
		});
		const result = await inquiryReplyDraftApprove(dependencies, {
			viewer: aliceWithShare,
			inquiryReplyDraftId: "d1" as InquiryReplyDraftId,
		});
		expect(result.status).toBe("approved");
		expect(repository.drafts.get("d1")?.approvedByUserId).toBe("alice");
		expect(repository.inquiries.get("i1")?.status).toBe("replyApproved");
	});

	it("keeps an already approved draft as approved without a second change", async () => {
		const repository = new InMemoryInquiryRepository();
		seedDraft(repository, "alice" as UserId);
		const { dependencies } = makeDependencies({
			inquiryRepository: repository,
			users: [aliceWithShare],
		});
		const result = await inquiryReplyDraftApprove(dependencies, {
			viewer: aliceWithShare,
			inquiryReplyDraftId: "d1" as InquiryReplyDraftId,
		});
		expect(result.status).toBe("approved");
	});

	it("returns notFound to a viewer of another tenant", async () => {
		const repository = new InMemoryInquiryRepository();
		seedDraft(repository);
		const { dependencies } = makeDependencies({
			inquiryRepository: repository,
			users: [carol],
		});
		expect(
			await inquiryReplyDraftApprove(dependencies, {
				viewer: carol,
				inquiryReplyDraftId: "d1" as InquiryReplyDraftId,
			}),
		).toEqual({ status: "notFound" });
	});
});
