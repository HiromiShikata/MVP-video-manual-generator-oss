import type { Inquiry, InquiryStatus } from "../../domain/inquiry/Inquiry";
import type {
	InquiryReplyDraft,
	InquiryReplyDraftAuthor,
	InquiryReplyDraftManualStep,
} from "../../domain/inquiry/InquiryReplyDraft";
import type { InquiryRepository } from "../../domain/inquiry/InquiryRepository";
import type {
	InquiryId,
	InquiryReplyDraftId,
	ManualId,
	TenantId,
	UserId,
} from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import { type D1Database, type D1Statement, runBatch } from "./D1Database";

type InquiryRow = {
	inquiry_id: string;
	tenant_id: string;
	inquiry_text: string;
	asked_by_user_id: string;
	asked_at: string;
	status: InquiryStatus;
};

type InquiryReplyDraftRow = {
	inquiry_reply_draft_id: string;
	inquiry_id: string;
	tenant_id: string;
	author_kind: "ai" | "person";
	author_user_id: string | null;
	reply_text: string;
	created_at: string;
	approved_by_user_id: string | null;
};

type InquiryReplyDraftManualStepRow = {
	inquiry_reply_draft_id: string;
	tenant_id: string;
	manual_id: string;
	manual_version_number: number;
	step_number: number;
};

const mapInquiry = (row: InquiryRow): Inquiry => ({
	inquiryId: row.inquiry_id as InquiryId,
	tenantId: row.tenant_id as TenantId,
	inquiryText: row.inquiry_text,
	askedByUserId: row.asked_by_user_id as UserId,
	askedAt: row.asked_at as UtcIso8601,
	status: row.status,
});

const mapAuthor = (row: InquiryReplyDraftRow): InquiryReplyDraftAuthor =>
	row.author_kind === "ai"
		? { kind: "ai" }
		: { kind: "person", userId: row.author_user_id as UserId };

const mapManualStep = (
	row: InquiryReplyDraftManualStepRow,
): InquiryReplyDraftManualStep => ({
	tenantId: row.tenant_id as TenantId,
	manualId: row.manual_id as ManualId,
	manualVersionNumber: row.manual_version_number,
	stepNumber: row.step_number,
});

export class D1InquiryRepository implements InquiryRepository {
	constructor(private readonly db: D1Database) {}

	async listInquiriesByTenant(input: {
		tenantId: TenantId;
	}): Promise<Inquiry[]> {
		const result = await this.db
			.prepare(
				"SELECT inquiry_id, tenant_id, inquiry_text, asked_by_user_id, asked_at, status FROM inquiries WHERE tenant_id = ? ORDER BY asked_at DESC, inquiry_id ASC",
			)
			.bind(input.tenantId)
			.all<InquiryRow>();
		return result.results.map(mapInquiry);
	}

	async findInquiryById(input: {
		tenantId: TenantId;
		inquiryId: InquiryId;
	}): Promise<Inquiry | null> {
		const row = await this.db
			.prepare(
				"SELECT inquiry_id, tenant_id, inquiry_text, asked_by_user_id, asked_at, status FROM inquiries WHERE tenant_id = ? AND inquiry_id = ?",
			)
			.bind(input.tenantId, input.inquiryId)
			.first<InquiryRow>();
		return row ? mapInquiry(row) : null;
	}

	async saveInquiry(input: { inquiry: Inquiry }): Promise<void> {
		const { inquiry } = input;
		await this.db
			.prepare(
				"INSERT INTO inquiries (inquiry_id, tenant_id, inquiry_text, asked_by_user_id, asked_at, status) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (inquiry_id) DO UPDATE SET status = excluded.status",
			)
			.bind(
				inquiry.inquiryId,
				inquiry.tenantId,
				inquiry.inquiryText,
				inquiry.askedByUserId,
				inquiry.askedAt,
				inquiry.status,
			)
			.run();
	}

	async listInquiryReplyDraftsByInquiry(input: {
		tenantId: TenantId;
		inquiryId: InquiryId;
	}): Promise<InquiryReplyDraft[]> {
		const result = await this.db
			.prepare(
				"SELECT inquiry_reply_draft_id, inquiry_id, tenant_id, author_kind, author_user_id, reply_text, created_at, approved_by_user_id FROM inquiry_reply_drafts WHERE tenant_id = ? AND inquiry_id = ? ORDER BY created_at ASC, inquiry_reply_draft_id ASC",
			)
			.bind(input.tenantId, input.inquiryId)
			.all<InquiryReplyDraftRow>();
		return Promise.all(result.results.map((row) => this.mapDraft(row)));
	}

	async findInquiryReplyDraftById(input: {
		tenantId: TenantId;
		inquiryReplyDraftId: InquiryReplyDraftId;
	}): Promise<InquiryReplyDraft | null> {
		const row = await this.db
			.prepare(
				"SELECT inquiry_reply_draft_id, inquiry_id, tenant_id, author_kind, author_user_id, reply_text, created_at, approved_by_user_id FROM inquiry_reply_drafts WHERE tenant_id = ? AND inquiry_reply_draft_id = ?",
			)
			.bind(input.tenantId, input.inquiryReplyDraftId)
			.first<InquiryReplyDraftRow>();
		return row ? this.mapDraft(row) : null;
	}

	async saveInquiryReplyDraft(input: {
		draft: InquiryReplyDraft;
	}): Promise<void> {
		const { draft } = input;
		const statements: D1Statement[] = [
			this.db
				.prepare(
					"INSERT INTO inquiry_reply_drafts (inquiry_reply_draft_id, inquiry_id, tenant_id, author_kind, author_user_id, reply_text, created_at, approved_by_user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (inquiry_reply_draft_id) DO UPDATE SET approved_by_user_id = excluded.approved_by_user_id",
				)
				.bind(
					draft.inquiryReplyDraftId,
					draft.inquiryId,
					draft.tenantId,
					draft.author.kind,
					draft.author.kind === "person" ? draft.author.userId : null,
					draft.replyText,
					draft.createdAt,
					draft.approvedByUserId,
				),
			...draft.citedManualSteps.map((step) =>
				this.db
					.prepare(
						"INSERT INTO inquiry_reply_draft_manual_steps (inquiry_reply_draft_id, tenant_id, manual_id, manual_version_number, step_number) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING",
					)
					.bind(
						draft.inquiryReplyDraftId,
						step.tenantId,
						step.manualId,
						step.manualVersionNumber,
						step.stepNumber,
					),
			),
		];
		await runBatch(this.db, statements);
	}

	private async mapDraft(
		row: InquiryReplyDraftRow,
	): Promise<InquiryReplyDraft> {
		const steps = await this.db
			.prepare(
				"SELECT inquiry_reply_draft_id, tenant_id, manual_id, manual_version_number, step_number FROM inquiry_reply_draft_manual_steps WHERE inquiry_reply_draft_id = ? ORDER BY manual_id, manual_version_number, step_number",
			)
			.bind(row.inquiry_reply_draft_id)
			.all<InquiryReplyDraftManualStepRow>();
		return {
			inquiryReplyDraftId: row.inquiry_reply_draft_id as InquiryReplyDraftId,
			inquiryId: row.inquiry_id as InquiryId,
			tenantId: row.tenant_id as TenantId,
			author: mapAuthor(row),
			replyText: row.reply_text,
			createdAt: row.created_at as UtcIso8601,
			citedManualSteps: steps.results.map(mapManualStep),
			approvedByUserId:
				row.approved_by_user_id === null
					? null
					: (row.approved_by_user_id as UserId),
		};
	}
}

type ManualNameRow = {
	manual_id: string;
	work_name: string;
};

export class D1InquiryManualNameReader {
	constructor(private readonly db: D1Database) {}

	async listManualNamesByTenant(input: {
		tenantId: TenantId;
	}): Promise<{ manualId: ManualId; manualName: string }[]> {
		const result = await this.db
			.prepare(
				"SELECT m.manual_id, w.work_name FROM manuals m INNER JOIN works w ON w.work_id = m.work_id INNER JOIN work_analyses wa ON wa.work_analysis_id = w.work_analysis_id WHERE wa.tenant_id = ?",
			)
			.bind(input.tenantId)
			.all<ManualNameRow>();
		return result.results.map((row) => ({
			manualId: row.manual_id as ManualId,
			manualName: row.work_name,
		}));
	}
}
