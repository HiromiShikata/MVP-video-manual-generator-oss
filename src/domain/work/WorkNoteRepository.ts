import type { TenantId, WorkNoteId } from "../shared/ids";
import type { WorkNote } from "./WorkNote";

export interface WorkNoteRepository {
	listWorkNotesByTenant(input: { tenantId: TenantId }): Promise<WorkNote[]>;
	listWorkNotesByWork(input: {
		tenantId: TenantId;
		workId: string;
	}): Promise<WorkNote[]>;
	findWorkNoteById(input: {
		tenantId: TenantId;
		workNoteId: WorkNoteId;
	}): Promise<WorkNote | null>;
	saveWorkNote(input: {
		tenantId: TenantId;
		workNote: WorkNote;
	}): Promise<void>;
}
