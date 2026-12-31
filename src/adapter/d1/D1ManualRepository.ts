import type { Manual } from "../../domain/manual/Manual";
import type { ManualFeedback } from "../../domain/manual/ManualFeedback";
import type { ManualVersion } from "../../domain/manual/ManualVersion";
import type { VideoEditInstruction } from "../../domain/manual/VideoEditInstruction";
import type { ManualId } from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { ManualRepository } from "../../usecase/manual/manualPorts";
import type { D1Like } from "./D1Like";

type ManualRow = {
	manual_id: string;
	work_id: string;
	voice_reuse_allowed: number;
};

type ManualVersionRow = {
	manual_id: string;
	manual_version_number: number;
	created_at: string;
	artifact_kinds: string;
};

type ManualFeedbackRow = {
	manual_id: string;
	manual_version_number: number;
	author_user_id: string;
	submitted_at: string;
	feedback_text: string;
};

type VideoEditInstructionRow = {
	manual_id: string;
	manual_version_number: number;
	edit_action: VideoEditInstruction["editAction"];
	start_offset_seconds: number;
	end_offset_seconds: number;
	applied_at: string | null;
};

const mapManual = (row: ManualRow): Manual => ({
	manualId: row.manual_id,
	workId: row.work_id,
	voiceReuseAllowed: row.voice_reuse_allowed === 1,
});

const mapManualVersion = (row: ManualVersionRow): ManualVersion => ({
	manualId: row.manual_id as ManualId,
	manualVersionNumber: row.manual_version_number,
	createdAt: row.created_at as UtcIso8601,
	artifactKinds: JSON.parse(
		row.artifact_kinds,
	) as ManualVersion["artifactKinds"],
});

const mapManualFeedback = (row: ManualFeedbackRow): ManualFeedback => ({
	manualId: row.manual_id,
	manualVersionNumber: row.manual_version_number,
	authorUserId: row.author_user_id,
	submittedAt: row.submitted_at,
	feedbackText: row.feedback_text,
});

const mapVideoEditInstruction = (
	row: VideoEditInstructionRow,
): VideoEditInstruction => ({
	manualId: row.manual_id as ManualId,
	manualVersionNumber: row.manual_version_number,
	editAction: row.edit_action,
	startOffsetSeconds: row.start_offset_seconds,
	endOffsetSeconds: row.end_offset_seconds,
	appliedAt: row.applied_at,
});

export class D1ManualRepository implements ManualRepository {
	constructor(private readonly db: D1Like) {}

	async findManualByWorkId(input: { workId: string }): Promise<Manual | null> {
		const row = await this.db
			.prepare(
				"SELECT manual_id, work_id, voice_reuse_allowed FROM manuals WHERE work_id = ?",
			)
			.bind(input.workId)
			.first<ManualRow>();
		return row ? mapManual(row) : null;
	}

	async saveManual(manual: Manual): Promise<void> {
		await this.db
			.prepare(
				"INSERT INTO manuals (manual_id, work_id, voice_reuse_allowed) VALUES (?, ?, ?)",
			)
			.bind(manual.manualId, manual.workId, manual.voiceReuseAllowed ? 1 : 0)
			.run();
	}

	async updateVoiceReuseAllowed(input: {
		manualId: ManualId;
		voiceReuseAllowed: boolean;
	}): Promise<void> {
		await this.db
			.prepare("UPDATE manuals SET voice_reuse_allowed = ? WHERE manual_id = ?")
			.bind(input.voiceReuseAllowed ? 1 : 0, input.manualId)
			.run();
	}

	async listManualVersionsByManualId(input: {
		manualId: ManualId;
	}): Promise<ManualVersion[]> {
		const result = await this.db
			.prepare(
				"SELECT manual_id, manual_version_number, created_at, artifact_kinds FROM manual_versions WHERE manual_id = ? ORDER BY manual_version_number ASC",
			)
			.bind(input.manualId)
			.all<ManualVersionRow>();
		return result.results.map(mapManualVersion);
	}

	async listManualVersionsByTenantId(input: {
		tenantId: string;
	}): Promise<ManualVersion[]> {
		const result = await this.db
			.prepare(
				"SELECT mv.manual_id, mv.manual_version_number, mv.created_at, mv.artifact_kinds FROM manual_versions mv INNER JOIN manuals m ON m.manual_id = mv.manual_id INNER JOIN works w ON w.work_id = m.work_id INNER JOIN work_analyses wa ON wa.work_analysis_id = w.work_analysis_id WHERE wa.tenant_id = ? ORDER BY mv.manual_id, mv.manual_version_number",
			)
			.bind(input.tenantId)
			.all<ManualVersionRow>();
		return result.results.map(mapManualVersion);
	}

	async saveManualVersion(version: ManualVersion): Promise<void> {
		await this.db
			.prepare(
				"INSERT INTO manual_versions (manual_id, manual_version_number, created_at, artifact_kinds) VALUES (?, ?, ?, ?)",
			)
			.bind(
				version.manualId,
				version.manualVersionNumber,
				version.createdAt,
				JSON.stringify(version.artifactKinds),
			)
			.run();
	}

	async deleteManualVersion(input: {
		manualId: ManualId;
		manualVersionNumber: number;
	}): Promise<void> {
		await this.db
			.prepare(
				"DELETE FROM manual_versions WHERE manual_id = ? AND manual_version_number = ?",
			)
			.bind(input.manualId, input.manualVersionNumber)
			.run();
	}

	async updateManualVersionArtifactKinds(input: {
		manualId: ManualId;
		manualVersionNumber: number;
		artifactKinds: ("video" | "document")[];
	}): Promise<void> {
		await this.db
			.prepare(
				"UPDATE manual_versions SET artifact_kinds = ? WHERE manual_id = ? AND manual_version_number = ?",
			)
			.bind(
				JSON.stringify(input.artifactKinds),
				input.manualId,
				input.manualVersionNumber,
			)
			.run();
	}

	async listManualFeedbacksByVersion(input: {
		manualId: ManualId;
		manualVersionNumber: number;
	}): Promise<ManualFeedback[]> {
		const result = await this.db
			.prepare(
				"SELECT manual_id, manual_version_number, author_user_id, submitted_at, feedback_text FROM manual_feedbacks WHERE manual_id = ? AND manual_version_number = ? ORDER BY submitted_at ASC",
			)
			.bind(input.manualId, input.manualVersionNumber)
			.all<ManualFeedbackRow>();
		return result.results.map(mapManualFeedback);
	}

	async saveManualFeedback(feedback: ManualFeedback): Promise<void> {
		await this.db
			.prepare(
				"INSERT INTO manual_feedbacks (manual_id, manual_version_number, author_user_id, submitted_at, feedback_text) VALUES (?, ?, ?, ?, ?)",
			)
			.bind(
				feedback.manualId,
				feedback.manualVersionNumber,
				feedback.authorUserId,
				feedback.submittedAt,
				feedback.feedbackText,
			)
			.run();
	}

	async listVideoEditInstructionsByVersion(input: {
		manualId: ManualId;
		manualVersionNumber: number;
	}): Promise<VideoEditInstruction[]> {
		const result = await this.db
			.prepare(
				"SELECT manual_id, manual_version_number, edit_action, start_offset_seconds, end_offset_seconds, applied_at FROM video_edit_instructions WHERE manual_id = ? AND manual_version_number = ?",
			)
			.bind(input.manualId, input.manualVersionNumber)
			.all<VideoEditInstructionRow>();
		return result.results.map(mapVideoEditInstruction);
	}

	async saveVideoEditInstruction(
		instruction: VideoEditInstruction,
	): Promise<void> {
		await this.db
			.prepare(
				"INSERT INTO video_edit_instructions (manual_id, manual_version_number, edit_action, start_offset_seconds, end_offset_seconds, applied_at) VALUES (?, ?, ?, ?, ?, ?)",
			)
			.bind(
				instruction.manualId,
				instruction.manualVersionNumber,
				instruction.editAction,
				instruction.startOffsetSeconds,
				instruction.endOffsetSeconds,
				instruction.appliedAt,
			)
			.run();
	}
}
