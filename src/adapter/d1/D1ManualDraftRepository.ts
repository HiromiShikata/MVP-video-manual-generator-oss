import type { ManualDocument } from "../../domain/manual/createManualDocument";
import type {
	ManualDraft,
	ManualDraftStep,
} from "../../domain/manual/ManualDraft";
import type {
	ManualDraftRepository,
	PublishedNoteBasedManualStep,
} from "../../domain/manual/ManualDraftRepository";
import type {
	ManualDraftId,
	ManualId,
	TenantId,
	UserId,
	WorkNoteId,
} from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { D1Database } from "./D1Database";
import { runBatch } from "./D1Database";
import type { ManualDraftDocumentStore } from "./D1R2ManualDocumentStore";

type Row = Record<string, unknown>;

const DRAFT_COLUMNS =
	"manual_draft_id, tenant_id, work_id, created_by_user_id, created_at, published_at, published_manual_id, published_manual_version_number, prerequisites, completion_criteria";

const parseStringArray = (value: unknown): string[] => {
	if (typeof value !== "string") throw new Error("expected a JSON text column");
	const parsed: unknown = JSON.parse(value);
	if (
		!Array.isArray(parsed) ||
		!parsed.every((item) => typeof item === "string")
	)
		throw new Error("expected a JSON array of strings");
	return parsed;
};

export class D1ManualDraftRepository implements ManualDraftRepository {
	constructor(
		private readonly database: D1Database,
		private readonly documentStore: ManualDraftDocumentStore,
	) {}

	async listPublishedNoteBasedManualSteps(input: {
		tenantId: TenantId;
	}): Promise<PublishedNoteBasedManualStep[]> {
		const result = await this.database
			.prepare(
				`SELECT d.tenant_id, d.published_manual_id, d.published_manual_version_number,
					s.step_number, s.step_title, d.work_id
				FROM manual_drafts d
				JOIN manual_draft_steps s ON s.manual_draft_id = d.manual_draft_id
				WHERE d.tenant_id = ? AND d.published_manual_id IS NOT NULL
				ORDER BY d.manual_draft_id, s.step_number`,
			)
			.bind(input.tenantId)
			.all<Row>();
		return result.results.map((row) => ({
			tenantId: row.tenant_id as TenantId,
			manualId: row.published_manual_id as ManualId,
			manualVersionNumber: row.published_manual_version_number as number,
			stepNumber: row.step_number as number,
			stepTitle: row.step_title as string,
			workId: row.work_id as string,
		}));
	}

	async listManualDraftsByWork(input: {
		tenantId: TenantId;
		workId: string;
	}): Promise<ManualDraft[]> {
		const result = await this.database
			.prepare(
				`SELECT ${DRAFT_COLUMNS} FROM manual_drafts WHERE tenant_id = ? AND work_id = ? ORDER BY created_at, manual_draft_id`,
			)
			.bind(input.tenantId, input.workId)
			.all<Row>();
		return Promise.all(result.results.map((row) => this.hydrate(row)));
	}

	async findManualDraftById(input: {
		tenantId: TenantId;
		manualDraftId: ManualDraftId;
	}): Promise<ManualDraft | null> {
		const row = await this.database
			.prepare(
				`SELECT ${DRAFT_COLUMNS} FROM manual_drafts WHERE tenant_id = ? AND manual_draft_id = ?`,
			)
			.bind(input.tenantId, input.manualDraftId)
			.first<Row>();
		return row === null ? null : this.hydrate(row);
	}

	async publishManualDraft(input: {
		draft: ManualDraft;
		document: ManualDocument;
		publishedAt: string;
	}): Promise<{ manualId: ManualId; manualVersionNumber: number }> {
		for (let attempt = 0; attempt < 5; attempt += 1) {
			const existing = await this.findPublishedIdentity(
				input.draft.manualDraftId,
			);
			if (existing !== null) return existing;
			const manualRow = await this.database
				.prepare("SELECT manual_id FROM manuals WHERE work_id = ?")
				.bind(input.draft.workId)
				.first<Row>();
			const manualId =
				manualRow?.manual_id !== undefined
					? (manualRow.manual_id as ManualId)
					: input.document.manualId;
			const versionRow = await this.database
				.prepare(
					"SELECT COALESCE(MAX(manual_version_number), 0) + 1 AS next_version_number FROM manual_versions WHERE manual_id = ?",
				)
				.bind(manualId)
				.first<Row>();
			const manualVersionNumber = versionRow?.next_version_number as number;
			const document = { ...input.document, manualId, manualVersionNumber };
			await this.documentStore.saveManualDraftDocument({
				manualDraftId: input.draft.manualDraftId,
				document,
			});
			const noteIds = [
				...new Set(input.draft.steps.flatMap((step) => step.citedWorkNoteIds)),
			];
			const draftExists =
				"EXISTS (SELECT 1 FROM manual_drafts WHERE manual_draft_id = ? AND published_at IS NULL)";
			const statements = [
				this.database
					.prepare(
						`INSERT OR IGNORE INTO manuals (manual_id, work_id, voice_reuse_allowed) SELECT ?, ?, 0 WHERE ${draftExists}`,
					)
					.bind(manualId, input.draft.workId, input.draft.manualDraftId),
				this.database
					.prepare(
						`INSERT INTO manual_versions (manual_id, manual_version_number, created_at, artifact_kinds) SELECT ?, ?, ?, ? WHERE ${draftExists}`,
					)
					.bind(
						manualId,
						manualVersionNumber,
						input.publishedAt,
						JSON.stringify(["document"]),
						input.draft.manualDraftId,
					),
				...noteIds.map((workNoteId) =>
					this.database
						.prepare(
							`INSERT OR IGNORE INTO manual_version_work_notes (manual_id, manual_version_number, work_note_id) SELECT ?, ?, ? WHERE ${draftExists}`,
						)
						.bind(
							manualId,
							manualVersionNumber,
							workNoteId,
							input.draft.manualDraftId,
						),
				),
				this.database
					.prepare(
						`UPDATE manual_drafts SET published_at = ?, published_manual_id = ?, published_manual_version_number = ? WHERE manual_draft_id = ? AND published_at IS NULL`,
					)
					.bind(
						input.publishedAt,
						manualId,
						manualVersionNumber,
						input.draft.manualDraftId,
					),
			];
			try {
				await runBatch(this.database, statements);
				const published = await this.findPublishedIdentity(
					input.draft.manualDraftId,
				);
				if (published !== null) return published;
			} catch (cause) {
				const published = await this.findPublishedIdentity(
					input.draft.manualDraftId,
				);
				if (published !== null) return published;
				const currentManual = await this.database
					.prepare("SELECT manual_id FROM manuals WHERE work_id = ?")
					.bind(input.draft.workId)
					.first<Row>();
				const competingVersion = await this.database
					.prepare(
						"SELECT 1 FROM manual_versions WHERE manual_id = ? AND manual_version_number = ?",
					)
					.bind(manualId, manualVersionNumber)
					.first<Row>();
				if (
					competingVersion === null &&
					(currentManual === null || currentManual.manual_id === manualId)
				)
					throw new Error("manual draft publishing failed", { cause });
			}
		}
		throw new Error("manual draft publishing failed");
	}

	private async findPublishedIdentity(
		manualDraftId: ManualDraftId,
	): Promise<{ manualId: ManualId; manualVersionNumber: number } | null> {
		const row = await this.database
			.prepare(
				"SELECT published_manual_id, published_manual_version_number FROM manual_drafts WHERE manual_draft_id = ? AND published_at IS NOT NULL",
			)
			.bind(manualDraftId)
			.first<Row>();
		return row === null
			? null
			: {
					manualId: row.published_manual_id as ManualId,
					manualVersionNumber: row.published_manual_version_number as number,
				};
	}

	async saveManualDraft(input: { manualDraft: ManualDraft }): Promise<void> {
		const draft = input.manualDraft;
		await this.database
			.prepare(
				`INSERT INTO manual_drafts (${DRAFT_COLUMNS})
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
				ON CONFLICT (manual_draft_id) DO UPDATE SET
					prerequisites = excluded.prerequisites,
					completion_criteria = excluded.completion_criteria`,
			)
			.bind(
				draft.manualDraftId,
				draft.tenantId,
				draft.workId,
				draft.createdByUserId,
				draft.createdAt,
				draft.publishedAt,
				draft.publishedManualId ?? null,
				draft.publishedManualVersionNumber ?? null,
				JSON.stringify(draft.prerequisites),
				JSON.stringify(draft.completionCriteria),
			)
			.run();
		await this.database
			.prepare(
				"DELETE FROM manual_draft_step_work_notes WHERE manual_draft_id = ?",
			)
			.bind(draft.manualDraftId)
			.run();
		await this.database
			.prepare("DELETE FROM manual_draft_steps WHERE manual_draft_id = ?")
			.bind(draft.manualDraftId)
			.run();
		for (const step of draft.steps) await this.insertStep(draft, step);
	}

	private async insertStep(
		draft: ManualDraft,
		step: ManualDraftStep,
	): Promise<void> {
		await this.database
			.prepare(
				"INSERT INTO manual_draft_steps (manual_draft_id, step_number, step_title, step_body) VALUES (?, ?, ?, ?)",
			)
			.bind(draft.manualDraftId, step.stepNumber, step.stepTitle, step.stepBody)
			.run();
		for (const workNoteId of step.citedWorkNoteIds)
			await this.database
				.prepare(
					"INSERT INTO manual_draft_step_work_notes (manual_draft_id, step_number, work_note_id) VALUES (?, ?, ?)",
				)
				.bind(draft.manualDraftId, step.stepNumber, workNoteId)
				.run();
	}

	private async hydrate(row: Row): Promise<ManualDraft> {
		const manualDraftId = row.manual_draft_id as ManualDraftId;
		const stepRows = await this.database
			.prepare(
				`SELECT s.step_number, s.step_title, s.step_body, w.work_note_id
				FROM manual_draft_steps s
				LEFT JOIN manual_draft_step_work_notes w
					ON w.manual_draft_id = s.manual_draft_id AND w.step_number = s.step_number
				WHERE s.manual_draft_id = ?
				ORDER BY s.step_number, w.work_note_id`,
			)
			.bind(manualDraftId)
			.all<Row>();
		const steps: ManualDraftStep[] = [];
		for (const stepRow of stepRows.results) {
			const stepNumber = stepRow.step_number as number;
			let step = steps[steps.length - 1];
			if (step === undefined || step.stepNumber !== stepNumber) {
				step = {
					stepNumber,
					stepTitle: stepRow.step_title as string,
					stepBody: stepRow.step_body as string,
					citedWorkNoteIds: [],
				};
				steps.push(step);
			}
			if (typeof stepRow.work_note_id === "string")
				step.citedWorkNoteIds.push(stepRow.work_note_id as WorkNoteId);
		}
		return {
			manualDraftId,
			workId: row.work_id as string,
			tenantId: row.tenant_id as TenantId,
			createdByUserId: row.created_by_user_id as UserId,
			createdAt: row.created_at as UtcIso8601,
			publishedAt: (row.published_at as UtcIso8601 | null) ?? null,
			publishedManualId:
				(row.published_manual_id as ManualId | null) ?? undefined,
			publishedManualVersionNumber:
				(row.published_manual_version_number as number | null) ?? undefined,
			prerequisites: parseStringArray(row.prerequisites),
			steps,
			completionCriteria: parseStringArray(row.completion_criteria),
			status: "draft",
		};
	}
}
