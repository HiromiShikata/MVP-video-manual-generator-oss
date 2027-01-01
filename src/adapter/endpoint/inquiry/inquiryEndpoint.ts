import type { Inquiry } from "../../../domain/inquiry/Inquiry";
import type { InquiryReplyDraft } from "../../../domain/inquiry/InquiryReplyDraft";
import type {
	InquiryId,
	InquiryReplyDraftId,
} from "../../../domain/shared/ids";
import type { User } from "../../../domain/user/User";
import type { InquiryUseCaseDependencies } from "../../../usecase/inquiry/inquiryPorts";
import {
	citationKey,
	type InquiryNames,
	inquiryCreate,
	inquiryGet,
	inquiryList,
	inquiryPersonReplyDraftCreate,
	inquiryReplyDraftApprove,
	inquiryReplyDraftCreate,
} from "../../../usecase/inquiry/inquiryUseCases";

export type InquiryEndpointDependencies = {
	viewerResolver: (request: Request) => Promise<User | null>;
	useCase: InquiryUseCaseDependencies;
};

const DEFAULT_LIMIT = 20;
const MAXIMUM_LIMIT = 100;

const json = (body: unknown, status = 200): Response =>
	Response.json(body, { status });

const inquiryResponse = (inquiry: Inquiry, names: InquiryNames) => ({
	inquiryId: inquiry.inquiryId,
	inquiryText: inquiry.inquiryText,
	askedByUserId: inquiry.askedByUserId,
	askedByDisplayName:
		names.displayNameByUserId.get(inquiry.askedByUserId) ?? null,
	askedAt: inquiry.askedAt,
	status: inquiry.status,
});

const replyDraftResponse = (draft: InquiryReplyDraft, names: InquiryNames) => ({
	inquiryReplyDraftId: draft.inquiryReplyDraftId,
	inquiryId: draft.inquiryId,
	author: draft.author,
	replyText: draft.replyText,
	createdAt: draft.createdAt,
	citedManualSteps: draft.citedManualSteps.map((step) => ({
		manualId: step.manualId,
		manualName: names.manualNamesById.get(step.manualId) ?? null,
		manualVersionNumber: step.manualVersionNumber,
		stepNumber: step.stepNumber,
		stepTitle: names.stepTitleByCitation.get(citationKey(step)) ?? null,
	})),
	approvedByUserId: draft.approvedByUserId,
	approvedByDisplayName:
		draft.approvedByUserId === null
			? null
			: (names.displayNameByUserId.get(draft.approvedByUserId) ?? null),
});

const parsePagination = (
	searchParams: URLSearchParams,
): { limit: number; offset: number } | null => {
	const limitText = searchParams.get("limit");
	const offsetText = searchParams.get("offset");
	const limit = limitText === null ? DEFAULT_LIMIT : Number(limitText);
	const offset = offsetText === null ? 0 : Number(offsetText);
	if (
		!Number.isInteger(limit) ||
		limit < 1 ||
		limit > MAXIMUM_LIMIT ||
		!Number.isInteger(offset) ||
		offset < 0
	)
		return null;
	return { limit, offset };
};

const readInquiryText = async (request: Request): Promise<string | null> => {
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return null;
	}
	if (
		typeof body !== "object" ||
		body === null ||
		!("inquiryText" in body) ||
		typeof body.inquiryText !== "string"
	)
		return null;
	return body.inquiryText;
};

type ReplyDraftRequestBody =
	{ kind: "ai" } | { kind: "person"; replyText: string };

const readReplyDraftRequestBody = async (
	request: Request,
): Promise<ReplyDraftRequestBody | null> => {
	const text = await request.text();
	if (text.trim() === "") return { kind: "ai" };
	let body: unknown;
	try {
		body = JSON.parse(text);
	} catch {
		return null;
	}
	if (
		typeof body !== "object" ||
		body === null ||
		!("replyText" in body) ||
		typeof body.replyText !== "string"
	)
		return null;
	return { kind: "person", replyText: body.replyText };
};

const INQUIRY_PATH = /^\/api\/inquiries\/?$/;
const INQUIRY_DETAIL_PATH = /^\/api\/inquiries\/([^/]+)$/;
const INQUIRY_REPLY_DRAFTS_PATH = /^\/api\/inquiries\/([^/]+)\/reply-drafts$/;
const INQUIRY_REPLY_DRAFT_APPROVE_PATH =
	/^\/api\/inquiry-reply-drafts\/([^/]+)\/approve$/;

export const isInquiryPath = (pathname: string): boolean =>
	pathname.startsWith("/api/inquiries") ||
	pathname.startsWith("/api/inquiry-reply-drafts");

export const handleInquiryRequest = async (
	request: Request,
	deps: InquiryEndpointDependencies,
): Promise<Response | null> => {
	const requestUrl = new URL(request.url);
	const pathname = requestUrl.pathname;
	const isListOrCreate = INQUIRY_PATH.test(pathname);
	const detailMatch = INQUIRY_DETAIL_PATH.exec(pathname);
	const replyDraftsMatch = INQUIRY_REPLY_DRAFTS_PATH.exec(pathname);
	const approveMatch = INQUIRY_REPLY_DRAFT_APPROVE_PATH.exec(pathname);
	const isKnownRoute =
		isListOrCreate ||
		detailMatch !== null ||
		replyDraftsMatch !== null ||
		approveMatch !== null;
	if (!isKnownRoute) return null;

	const viewer = await deps.viewerResolver(request);
	if (viewer === null) return json({ error: "unauthorized" }, 401);

	if (isListOrCreate && request.method === "GET") {
		const pagination = parsePagination(requestUrl.searchParams);
		if (pagination === null) return json({ error: "invalidPagination" }, 400);
		const result = await inquiryList(deps.useCase, {
			viewer,
			limit: pagination.limit,
			offset: pagination.offset,
		});
		return json({
			inquiries: result.inquiries.map((inquiry) =>
				inquiryResponse(inquiry, result.names),
			),
			total: result.total,
			limit: pagination.limit,
			offset: pagination.offset,
		});
	}

	if (isListOrCreate && request.method === "POST") {
		const inquiryText = await readInquiryText(request);
		if (inquiryText === null) return json({ error: "invalidBody" }, 400);
		const result = await inquiryCreate(deps.useCase, { viewer, inquiryText });
		if (result.status === "viewerNotActive")
			return json({ error: "viewerNotActive" }, 403);
		if (result.status === "emptyInquiryText")
			return json({ error: "emptyInquiryText" }, 400);
		if (result.status === "inquiryTextTooLong")
			return json({ error: "inquiryTextTooLong" }, 400);
		return json(
			{ inquiry: inquiryResponse(result.inquiry, result.names) },
			201,
		);
	}

	if (detailMatch !== null && request.method === "GET") {
		const result = await inquiryGet(deps.useCase, {
			viewer,
			inquiryId: decodeURIComponent(detailMatch[1]) as InquiryId,
		});
		if (result.status === "notFound") return json({ error: "notFound" }, 404);
		return json({
			inquiry: inquiryResponse(result.inquiry, result.names),
			replyDrafts: result.replyDrafts.map((draft) =>
				replyDraftResponse(draft, result.names),
			),
		});
	}

	if (replyDraftsMatch !== null && request.method === "POST") {
		const requestBody = await readReplyDraftRequestBody(request);
		if (requestBody === null) return json({ error: "invalidBody" }, 400);
		const inquiryId = decodeURIComponent(replyDraftsMatch[1]) as InquiryId;
		if (requestBody.kind === "person") {
			const result = await inquiryPersonReplyDraftCreate(deps.useCase, {
				viewer,
				inquiryId,
				replyText: requestBody.replyText,
			});
			switch (result.status) {
				case "created":
					return json(
						{
							inquiry: inquiryResponse(result.inquiry, result.names),
							replyDraft: replyDraftResponse(result.draft, result.names),
						},
						201,
					);
				case "notFound":
					return json({ error: "notFound" }, 404);
				case "emptyReplyText":
					return json({ error: "emptyReplyText" }, 400);
				case "replyTextTooLong":
					return json({ error: "replyTextTooLong" }, 400);
			}
		}
		const result = await inquiryReplyDraftCreate(deps.useCase, {
			viewer,
			inquiryId,
		});
		switch (result.status) {
			case "created":
				return json(
					{
						inquiry: inquiryResponse(result.inquiry, result.names),
						replyDraft: replyDraftResponse(result.draft, result.names),
					},
					201,
				);
			case "needsPersonReply":
				return json({
					inquiry: inquiryResponse(result.inquiry, result.names),
					replyDraft: null,
				});
			case "notFound":
				return json({ error: "notFound" }, 404);
			case "limitReached":
				return json(
					{ error: "dailyLimitReached", availableAt: result.availableAt },
					429,
				);
			case "emptyReplyText":
				return json({ error: "emptyReplyText" }, 400);
			case "aiOutputRejected":
				return json({ error: "aiOutputRejected", reason: result.reason }, 502);
		}
	}

	if (approveMatch !== null && request.method === "POST") {
		const result = await inquiryReplyDraftApprove(deps.useCase, {
			viewer,
			inquiryReplyDraftId: decodeURIComponent(
				approveMatch[1],
			) as InquiryReplyDraftId,
		});
		switch (result.status) {
			case "approved":
				return json({
					inquiry: inquiryResponse(result.inquiry, result.names),
					replyDraft: replyDraftResponse(result.draft, result.names),
				});
			case "notFound":
				return json({ error: "notFound" }, 404);
			case "forbidden":
				return json({ error: "forbidden" }, 403);
			case "noEvidence":
				return json({ error: "noEvidence" }, 409);
		}
	}

	return json({ error: "methodNotAllowed" }, 405);
};
