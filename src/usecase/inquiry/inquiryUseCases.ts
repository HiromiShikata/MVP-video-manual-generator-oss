import { canViewInquiry } from "../../domain/inquiry/canViewInquiry";
import type { Inquiry } from "../../domain/inquiry/Inquiry";
import type {
	InquiryReplyDraft,
	InquiryReplyDraftManualStep,
} from "../../domain/inquiry/InquiryReplyDraft";
import {
	approveInquiryReplyDraft,
	createAiInquiryReplyDraft,
	createPersonInquiryReplyDraft,
} from "../../domain/inquiry/InquiryReplyDraftRules";
import type {
	InquiryId,
	InquiryReplyDraftId,
	ManualId,
	TenantId,
	UserId,
} from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import { consumeDailyOperation } from "../../domain/usage/consumeDailyOperation";
import { nextUsageAvailableAt } from "../../domain/usage/UsageCount";
import type { User } from "../../domain/user/User";
import type {
	InquiryCandidateManualStep,
	InquiryReplyDraftWriterCitation,
	InquiryUseCaseDependencies,
	InquiryVisibilityContext,
} from "./inquiryPorts";
import { listPublishedManualCandidateSteps } from "./listPublishedManualCandidateSteps";

export const INQUIRY_TEXT_MAXIMUM_CHARACTERS = 2000;
export const REPLY_TEXT_MAXIMUM_CHARACTERS = 4000;

export type ManualNamesById = ReadonlyMap<ManualId, string>;

export type InquiryNames = {
	manualNamesById: ManualNamesById;
	displayNameByUserId: ReadonlyMap<UserId, string>;
	stepTitleByCitation: ReadonlyMap<string, string>;
};

type CitedStepKey = {
	manualId: ManualId;
	manualVersionNumber: number;
	stepNumber: number;
};

export const citationKey = (citation: CitedStepKey): string =>
	`${citation.manualId}:${citation.manualVersionNumber}:${citation.stepNumber}`;

const loadVisibilityContext = async (
	deps: InquiryUseCaseDependencies,
	viewer: User,
): Promise<InquiryVisibilityContext> => {
	const [users, positions, roles] = await Promise.all([
		deps.userRepository.listUsers({ tenantId: viewer.tenantId }),
		deps.positionRepository.listPositions({ tenantId: viewer.tenantId }),
		deps.roleRepository.listRoles({ tenantId: viewer.tenantId }),
	]);
	return {
		usersById: new Map(users.map((user) => [user.userId, user])),
		positions,
		roles,
	};
};

const isInquiryVisible = (
	viewer: User,
	inquiry: Inquiry,
	context: InquiryVisibilityContext,
): boolean => {
	const askedBy = context.usersById.get(inquiry.askedByUserId);
	return (
		askedBy !== undefined &&
		canViewInquiry({
			viewer,
			inquiry,
			askedBy,
			positions: context.positions,
			roles: context.roles,
		})
	);
};

const loadManualNames = async (
	deps: InquiryUseCaseDependencies,
	tenantId: TenantId,
): Promise<ManualNamesById> =>
	new Map(
		(await deps.manualNameReader.listManualNamesByTenant({ tenantId })).map(
			(entry) => [entry.manualId, entry.manualName],
		),
	);

const loadInquiryNames = async (
	deps: InquiryUseCaseDependencies,
	tenantId: TenantId,
	citations: CitedStepKey[],
): Promise<InquiryNames> => {
	const [users, manualNamesById] = await Promise.all([
		deps.userRepository.listUsers({ tenantId }),
		loadManualNames(deps, tenantId),
	]);
	const versions = new Map(
		citations.map((citation) => [
			`${citation.manualId}:${citation.manualVersionNumber}`,
			citation,
		]),
	);
	const stepTitleByCitation = new Map<string, string>();
	for (const version of versions.values()) {
		const document = await deps.manualDocumentStore.findManualDocument({
			manualId: version.manualId,
			manualVersionNumber: version.manualVersionNumber,
		});
		if (document === null) continue;
		for (const step of document.steps)
			stepTitleByCitation.set(
				citationKey({
					manualId: version.manualId,
					manualVersionNumber: version.manualVersionNumber,
					stepNumber: step.stepNumber,
				}),
				step.instruction,
			);
	}
	return {
		manualNamesById,
		displayNameByUserId: new Map(
			users.map((user) => [user.userId, user.displayName]),
		),
		stepTitleByCitation,
	};
};

const citationsOf = (drafts: InquiryReplyDraft[]): CitedStepKey[] =>
	drafts.flatMap((draft) => draft.citedManualSteps);

export type InquiryListResult = {
	inquiries: Inquiry[];
	total: number;
	names: InquiryNames;
};

export const inquiryList = async (
	deps: InquiryUseCaseDependencies,
	input: { viewer: User; limit: number; offset: number },
): Promise<InquiryListResult> => {
	const [inquiries, context, names] = await Promise.all([
		deps.inquiryRepository.listInquiriesByTenant({
			tenantId: input.viewer.tenantId,
		}),
		loadVisibilityContext(deps, input.viewer),
		loadInquiryNames(deps, input.viewer.tenantId, []),
	]);
	const visible = inquiries.filter((inquiry) =>
		isInquiryVisible(input.viewer, inquiry, context),
	);
	return {
		inquiries: visible.slice(input.offset, input.offset + input.limit),
		total: visible.length,
		names,
	};
};

export type InquiryGetResult =
	| {
			status: "ok";
			inquiry: Inquiry;
			replyDrafts: InquiryReplyDraft[];
			names: InquiryNames;
	  }
	| { status: "notFound" };

export const inquiryGet = async (
	deps: InquiryUseCaseDependencies,
	input: { viewer: User; inquiryId: InquiryId },
): Promise<InquiryGetResult> => {
	const inquiry = await deps.inquiryRepository.findInquiryById({
		tenantId: input.viewer.tenantId,
		inquiryId: input.inquiryId,
	});
	if (inquiry === null) return { status: "notFound" };
	const context = await loadVisibilityContext(deps, input.viewer);
	if (!isInquiryVisible(input.viewer, inquiry, context))
		return { status: "notFound" };
	const replyDrafts =
		await deps.inquiryRepository.listInquiryReplyDraftsByInquiry({
			tenantId: input.viewer.tenantId,
			inquiryId: inquiry.inquiryId,
		});
	const names = await loadInquiryNames(
		deps,
		input.viewer.tenantId,
		citationsOf(replyDrafts),
	);
	return { status: "ok", inquiry, replyDrafts, names };
};

export type InquiryCreateResult =
	| { status: "created"; inquiry: Inquiry; names: InquiryNames }
	| { status: "viewerNotActive" }
	| { status: "emptyInquiryText" }
	| { status: "inquiryTextTooLong" };

export const inquiryCreate = async (
	deps: InquiryUseCaseDependencies,
	input: { viewer: User; inquiryText: string },
): Promise<InquiryCreateResult> => {
	if (input.viewer.accountStatus !== "active")
		return { status: "viewerNotActive" };
	const inquiryText = input.inquiryText.trim();
	if (inquiryText === "") return { status: "emptyInquiryText" };
	if (inquiryText.length > INQUIRY_TEXT_MAXIMUM_CHARACTERS)
		return { status: "inquiryTextTooLong" };
	const inquiry: Inquiry = {
		inquiryId: deps.newId() as InquiryId,
		tenantId: input.viewer.tenantId,
		inquiryText,
		askedByUserId: input.viewer.userId,
		askedAt: deps.now() as UtcIso8601,
		status: "needsPersonReply",
	};
	await deps.inquiryRepository.saveInquiry({ inquiry });
	return {
		status: "created",
		inquiry,
		names: await loadInquiryNames(deps, input.viewer.tenantId, []),
	};
};

export type InquiryReplyDraftCreateResult =
	| {
			status: "created";
			inquiry: Inquiry;
			draft: InquiryReplyDraft;
			names: InquiryNames;
	  }
	| { status: "needsPersonReply"; inquiry: Inquiry; names: InquiryNames }
	| { status: "notFound" }
	| { status: "limitReached"; availableAt: UtcIso8601 }
	| { status: "emptyReplyText" }
	| {
			status: "aiOutputRejected";
			reason: "citationNotProvided" | "emptyReplyText";
	  };

const findVisibleInquiry = async (
	deps: InquiryUseCaseDependencies,
	viewer: User,
	inquiryId: InquiryId,
): Promise<Inquiry | null> => {
	const inquiry = await deps.inquiryRepository.findInquiryById({
		tenantId: viewer.tenantId,
		inquiryId,
	});
	if (inquiry === null) return null;
	const context = await loadVisibilityContext(deps, viewer);
	return isInquiryVisible(viewer, inquiry, context) ? inquiry : null;
};

export const inquiryReplyDraftCreate = async (
	deps: InquiryUseCaseDependencies,
	input: { viewer: User; inquiryId: InquiryId },
): Promise<InquiryReplyDraftCreateResult> => {
	const inquiry = await findVisibleInquiry(deps, input.viewer, input.inquiryId);
	if (inquiry === null) return { status: "notFound" };

	const candidateSteps = await listPublishedManualCandidateSteps({
		viewer: input.viewer,
		tenantId: input.viewer.tenantId,
		manualRepository: deps.manualRepository,
		manualDocumentStore: deps.manualDocumentStore,
		manualNameReader: deps.manualNameReader,
	});
	const occurredAt = deps.now() as UtcIso8601;
	const newDraftId = deps.newId() as InquiryReplyDraftId;

	if (candidateSteps.length === 0) {
		const needsPersonInquiry: Inquiry = {
			...inquiry,
			status: "needsPersonReply",
		};
		await deps.inquiryRepository.saveInquiry({ inquiry: needsPersonInquiry });
		return {
			status: "needsPersonReply",
			inquiry: needsPersonInquiry,
			names: await loadInquiryNames(deps, input.viewer.tenantId, []),
		};
	}

	const counted = await consumeDailyOperation({
		usageCountRepository: deps.usageCountRepository,
		userId: input.viewer.userId as UserId,
		operation: "createInquiryReplyDraft",
		occurredAt,
	});
	if (counted.status === "limitReached")
		return {
			status: "limitReached",
			availableAt: nextUsageAvailableAt(occurredAt),
		};

	const output = await deps.inquiryReplyDraftWriter.writeInquiryReplyDraft({
		inquiryText: inquiry.inquiryText,
		candidateManualSteps: candidateSteps,
	});
	if (!output.hasEvidence) {
		const needsPersonInquiry: Inquiry = {
			...inquiry,
			status: "needsPersonReply",
		};
		await deps.inquiryRepository.saveInquiry({ inquiry: needsPersonInquiry });
		return {
			status: "needsPersonReply",
			inquiry: needsPersonInquiry,
			names: await loadInquiryNames(deps, input.viewer.tenantId, []),
		};
	}

	const citedManualSteps: InquiryReplyDraftManualStep[] = [];
	for (const citation of output.citedManualSteps) {
		const resolved = resolveCitation(citation, candidateSteps);
		if (resolved === null)
			return { status: "aiOutputRejected", reason: "citationNotProvided" };
		citedManualSteps.push(resolved);
	}

	const decided = createAiInquiryReplyDraft({
		inquiryReplyDraftId: newDraftId,
		inquiry,
		replyText: output.replyText,
		createdAt: occurredAt,
		citedManualSteps,
		publishedManualSteps: candidateSteps,
	});
	switch (decided.status) {
		case "aiDraftCreated":
			await deps.inquiryRepository.saveInquiryReplyDraft({
				draft: decided.draft,
			});
			await deps.inquiryRepository.saveInquiry({ inquiry: decided.inquiry });
			return {
				status: "created",
				inquiry: decided.inquiry,
				draft: decided.draft,
				names: await loadInquiryNames(deps, input.viewer.tenantId, [
					...decided.draft.citedManualSteps,
				]),
			};
		case "needsPersonReply":
			await deps.inquiryRepository.saveInquiry({ inquiry: decided.inquiry });
			return {
				status: "needsPersonReply",
				inquiry: decided.inquiry,
				names: await loadInquiryNames(deps, input.viewer.tenantId, []),
			};
		case "error":
			return { status: "aiOutputRejected", reason: decided.reason };
	}
};

export type InquiryPersonReplyDraftCreateResult =
	| {
			status: "created";
			inquiry: Inquiry;
			draft: InquiryReplyDraft;
			names: InquiryNames;
	  }
	| { status: "notFound" }
	| { status: "emptyReplyText" }
	| { status: "replyTextTooLong" };

export const inquiryPersonReplyDraftCreate = async (
	deps: InquiryUseCaseDependencies,
	input: { viewer: User; inquiryId: InquiryId; replyText: string },
): Promise<InquiryPersonReplyDraftCreateResult> => {
	const inquiry = await findVisibleInquiry(deps, input.viewer, input.inquiryId);
	if (inquiry === null) return { status: "notFound" };
	if (input.replyText.trim().length > REPLY_TEXT_MAXIMUM_CHARACTERS)
		return { status: "replyTextTooLong" };
	const result = createPersonInquiryReplyDraft({
		inquiryReplyDraftId: deps.newId() as InquiryReplyDraftId,
		inquiry,
		personUserId: input.viewer.userId,
		replyText: input.replyText,
		createdAt: deps.now() as UtcIso8601,
	});
	if (result.status === "error") return { status: "emptyReplyText" };
	await deps.inquiryRepository.saveInquiryReplyDraft({ draft: result.draft });
	return {
		status: "created",
		inquiry,
		draft: result.draft,
		names: await loadInquiryNames(deps, input.viewer.tenantId, [
			...result.draft.citedManualSteps,
		]),
	};
};

const resolveCitation = (
	citation: InquiryReplyDraftWriterCitation,
	candidateSteps: InquiryCandidateManualStep[],
): InquiryReplyDraftManualStep | null => {
	const candidate = candidateSteps.find(
		(step) =>
			step.manualId === citation.manualId &&
			step.manualVersionNumber === citation.manualVersionNumber &&
			step.stepNumber === citation.stepNumber,
	);
	return candidate === undefined
		? null
		: {
				tenantId: candidate.tenantId,
				manualId: candidate.manualId,
				manualVersionNumber: candidate.manualVersionNumber,
				stepNumber: candidate.stepNumber,
			};
};

export type InquiryReplyDraftApproveResult =
	| {
			status: "approved";
			inquiry: Inquiry;
			draft: InquiryReplyDraft;
			names: InquiryNames;
	  }
	| { status: "notFound" }
	| { status: "forbidden" }
	| { status: "noEvidence" };

export const inquiryReplyDraftApprove = async (
	deps: InquiryUseCaseDependencies,
	input: { viewer: User; inquiryReplyDraftId: InquiryReplyDraftId },
): Promise<InquiryReplyDraftApproveResult> => {
	const draft = await deps.inquiryRepository.findInquiryReplyDraftById({
		tenantId: input.viewer.tenantId,
		inquiryReplyDraftId: input.inquiryReplyDraftId,
	});
	if (draft === null) return { status: "notFound" };
	const inquiry = await findVisibleInquiry(deps, input.viewer, draft.inquiryId);
	if (inquiry === null) return { status: "notFound" };
	const context = await loadVisibilityContext(deps, input.viewer);
	if (draft.approvedByUserId !== null)
		return {
			status: "approved",
			inquiry,
			draft,
			names: await loadInquiryNames(deps, input.viewer.tenantId, [
				...draft.citedManualSteps,
			]),
		};
	if (draft.author.kind === "ai" && draft.citedManualSteps.length === 0)
		return { status: "noEvidence" };
	const result = approveInquiryReplyDraft({
		draft,
		approver: { kind: "person", user: input.viewer },
		roles: context.roles,
	});
	if (result.status === "error") return { status: "forbidden" };
	await deps.inquiryRepository.saveInquiryReplyDraft({ draft: result.draft });
	const approvedInquiry: Inquiry = { ...inquiry, status: "replyApproved" };
	await deps.inquiryRepository.saveInquiry({ inquiry: approvedInquiry });
	return {
		status: "approved",
		inquiry: approvedInquiry,
		draft: result.draft,
		names: await loadInquiryNames(deps, input.viewer.tenantId, [
			...result.draft.citedManualSteps,
		]),
	};
};
