import type { TenantId, UserId, WorkNoteId } from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { UserRegisteredWork } from "../../domain/work/UserRegisteredWork";
import type { UserRegisteredWorkRepository } from "../../domain/work/UserRegisteredWorkRepository";
import type { WorkNote } from "../../domain/work/WorkNote";
import type { WorkNoteRepository } from "../../domain/work/WorkNoteRepository";
import type { D1Database } from "./D1Database";

type Row = Record<string, unknown>;

const toWorkNote = (row: Row): WorkNote => ({
	workNoteId: row.work_note_id as WorkNoteId,
	workId: row.work_id as string,
	tenantId: row.tenant_id as TenantId,
	authorUserId: row.author_user_id as UserId,
	inputKind: row.input_kind as WorkNote["inputKind"],
	noteText: row.note_text as string,
	createdAt: row.created_at as UtcIso8601,
});

const toUserRegisteredWork = (row: Row): UserRegisteredWork => ({
	workId: row.work_id as string,
	tenantId: row.tenant_id as TenantId,
	workName: row.work_name as string,
	workOrigin: "userRegistration",
	registeredByUserId: row.registered_by_user_id as UserId,
});

const WORK_NOTE_COLUMNS =
	"work_note_id, work_id, tenant_id, author_user_id, input_kind, note_text, created_at";

const USER_REGISTERED_WORK_COLUMNS =
	"work_id, tenant_id, work_name, registered_by_user_id";

export class D1WorkNoteRepository implements WorkNoteRepository {
	constructor(private readonly database: D1Database) {}

	async listWorkNotesByTenant(input: {
		tenantId: TenantId;
	}): Promise<WorkNote[]> {
		const result = await this.database
			.prepare(
				`SELECT ${WORK_NOTE_COLUMNS} FROM work_notes WHERE tenant_id = ? ORDER BY created_at, work_note_id`,
			)
			.bind(input.tenantId)
			.all<Row>();
		return result.results.map(toWorkNote);
	}

	async listWorkNotesByWork(input: {
		tenantId: TenantId;
		workId: string;
	}): Promise<WorkNote[]> {
		const result = await this.database
			.prepare(
				`SELECT ${WORK_NOTE_COLUMNS} FROM work_notes WHERE tenant_id = ? AND work_id = ? ORDER BY created_at, work_note_id`,
			)
			.bind(input.tenantId, input.workId)
			.all<Row>();
		return result.results.map(toWorkNote);
	}

	async findWorkNoteById(input: {
		tenantId: TenantId;
		workNoteId: WorkNoteId;
	}): Promise<WorkNote | null> {
		const row = await this.database
			.prepare(
				`SELECT ${WORK_NOTE_COLUMNS} FROM work_notes WHERE tenant_id = ? AND work_note_id = ?`,
			)
			.bind(input.tenantId, input.workNoteId)
			.first<Row>();
		return row === null ? null : toWorkNote(row);
	}

	async saveWorkNote(input: {
		tenantId: TenantId;
		workNote: WorkNote;
	}): Promise<void> {
		if (input.workNote.tenantId !== input.tenantId)
			throw new Error(
				"work note tenant does not match the tenant it is saved to",
			);
		await this.database
			.prepare(
				`INSERT INTO work_notes (${WORK_NOTE_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?)`,
			)
			.bind(
				input.workNote.workNoteId,
				input.workNote.workId,
				input.workNote.tenantId,
				input.workNote.authorUserId,
				input.workNote.inputKind,
				input.workNote.noteText,
				input.workNote.createdAt,
			)
			.run();
	}
}

export class D1UserRegisteredWorkRepository
	implements UserRegisteredWorkRepository
{
	constructor(private readonly database: D1Database) {}

	async listUserRegisteredWorksByTenant(input: {
		tenantId: TenantId;
	}): Promise<UserRegisteredWork[]> {
		const result = await this.database
			.prepare(
				`SELECT ${USER_REGISTERED_WORK_COLUMNS} FROM user_registered_works WHERE tenant_id = ? ORDER BY registered_at, work_id`,
			)
			.bind(input.tenantId)
			.all<Row>();
		return result.results.map(toUserRegisteredWork);
	}

	async findUserRegisteredWorkById(input: {
		tenantId: TenantId;
		workId: string;
	}): Promise<UserRegisteredWork | null> {
		const row = await this.database
			.prepare(
				`SELECT ${USER_REGISTERED_WORK_COLUMNS} FROM user_registered_works WHERE tenant_id = ? AND work_id = ?`,
			)
			.bind(input.tenantId, input.workId)
			.first<Row>();
		return row === null ? null : toUserRegisteredWork(row);
	}

	async saveUserRegisteredWork(input: {
		work: UserRegisteredWork;
		registeredAt: UtcIso8601;
	}): Promise<void> {
		await this.database
			.prepare(
				`INSERT INTO user_registered_works (${USER_REGISTERED_WORK_COLUMNS}, registered_at) VALUES (?, ?, ?, ?, ?)`,
			)
			.bind(
				input.work.workId,
				input.work.tenantId,
				input.work.workName,
				input.work.registeredByUserId,
				input.registeredAt,
			)
			.run();
	}
}
