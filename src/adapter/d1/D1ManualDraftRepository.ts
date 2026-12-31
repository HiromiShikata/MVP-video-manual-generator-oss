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

type Row = Record<string, unknown>;

const DRAFT_COLUMNS =
	"manual_draft_id, tenant_id, work_id, created_by_user_id, created_at, published_at, prerequisites, completion_criteria";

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
	constructor(private readonly database: D1Database) {}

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

	async saveManualDraft(input: { manualDraft: ManualDraft }): Promise<void> {
		const draft = input.manualDraft;
		await this.database
			.prepare(
				`INSERT INTO manual_drafts (${DRAFT_COLUMNS})
				VALUES (?, ?, ?, ?, ?, ?, ?, ?)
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
			prerequisites: parseStringArray(row.prerequisites),
			steps,
			completionCriteria: parseStringArray(row.completion_criteria),
			status: "draft",
		};
	}
}
