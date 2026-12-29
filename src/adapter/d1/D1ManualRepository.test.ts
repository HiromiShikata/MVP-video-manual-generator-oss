import { describe, expect, it } from "vitest";
import type { ManualId } from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { D1Like } from "./D1Like";
import { D1ManualRepository } from "./D1ManualRepository";

type RecordedStatement = { query: string; values: unknown[] };

type ConfiguredRows = { firstRow?: unknown; allRows?: unknown[] };

const createRecordingDb = (configured: ConfiguredRows = {}) => {
	const statements: RecordedStatement[] = [];
	const db: D1Like = {
		prepare: (query) => ({
			bind: (...values: unknown[]) => {
				const statement: RecordedStatement = { query, values };
				return {
					run: async () => {
						statements.push(statement);
						return {};
					},
					all: async <T>() => {
						statements.push(statement);
						return { results: (configured.allRows ?? []) as T[] };
					},
					first: async <T>() => {
						statements.push(statement);
						return (configured.firstRow ?? null) as T | null;
					},
				};
			},
		}),
	};
	return { db, statements };
};

const manualId = "manual-1" as ManualId;
const createdAt = "2026-12-23T09:00:00Z" as UtcIso8601;

type SaveCase = {
	title: string;
	table: string;
	save: (repository: D1ManualRepository) => Promise<void>;
	values: unknown[];
};

const saveCases: SaveCase[] = [
	{
		title: "saveManual binds voice reuse true as 1 in manuals column order",
		table: "manuals",
		save: (repository) =>
			repository.saveManual({
				manualId,
				workId: "work-1",
				voiceReuseAllowed: true,
			}),
		values: ["manual-1", "work-1", 1],
	},
	{
		title: "saveManual binds voice reuse false as 0 in manuals column order",
		table: "manuals",
		save: (repository) =>
			repository.saveManual({
				manualId,
				workId: "work-1",
				voiceReuseAllowed: false,
			}),
		values: ["manual-1", "work-1", 0],
	},
	{
		title:
			"saveManualVersion binds artifact kinds as a JSON array in manual_versions column order",
		table: "manual_versions",
		save: (repository) =>
			repository.saveManualVersion({
				manualId,
				manualVersionNumber: 2,
				createdAt,
				artifactKinds: ["video", "document"],
			}),
		values: ["manual-1", 2, "2026-12-23T09:00:00Z", '["video","document"]'],
	},
	{
		title: "saveManualFeedback binds values in manual_feedbacks column order",
		table: "manual_feedbacks",
		save: (repository) =>
			repository.saveManualFeedback({
				manualId,
				manualVersionNumber: 2,
				authorUserId: "user-1",
				submittedAt: "2026-12-23T09:30:00Z",
				feedbackText: "Looks good",
			}),
		values: ["manual-1", 2, "user-1", "2026-12-23T09:30:00Z", "Looks good"],
	},
	{
		title:
			"saveVideoEditInstruction binds a null applied time as null in video_edit_instructions column order",
		table: "video_edit_instructions",
		save: (repository) =>
			repository.saveVideoEditInstruction({
				manualId,
				manualVersionNumber: 2,
				editAction: "cut",
				startOffsetSeconds: 3,
				endOffsetSeconds: 9,
				appliedAt: null,
			}),
		values: ["manual-1", 2, "cut", 3, 9, null],
	},
	{
		title: "saveVideoEditInstruction binds an applied time as its string value",
		table: "video_edit_instructions",
		save: (repository) =>
			repository.saveVideoEditInstruction({
				manualId,
				manualVersionNumber: 2,
				editAction: "blackout",
				startOffsetSeconds: 3,
				endOffsetSeconds: 9,
				appliedAt: "2026-12-23T10:00:00Z",
			}),
		values: ["manual-1", 2, "blackout", 3, 9, "2026-12-23T10:00:00Z"],
	},
];

describe("D1ManualRepository save methods", () => {
	it.each(saveCases)("$title", async ({ table, save, values }) => {
		const { db, statements } = createRecordingDb();

		await save(new D1ManualRepository(db));

		expect(statements).toHaveLength(1);
		const [statement] = statements;
		expect(statement.query.startsWith(`INSERT INTO ${table} `)).toBe(true);
		expect(statement.values).toEqual(values);
	});

	it("updateManualVersionArtifactKinds updates the artifact kinds for a version", async () => {
		const { db, statements } = createRecordingDb();

		await (
			new D1ManualRepository(db) as unknown as {
				updateManualVersionArtifactKinds(input: {
					manualId: ManualId;
					manualVersionNumber: number;
					artifactKinds: ("video" | "document")[];
				}): Promise<void>;
			}
		).updateManualVersionArtifactKinds({
			manualId,
			manualVersionNumber: 5,
			artifactKinds: ["document", "video"],
		});

		expect(statements).toEqual([
			{
				query:
					"UPDATE manual_versions SET artifact_kinds = ? WHERE manual_id = ? AND manual_version_number = ?",
				values: ['["document","video"]', "manual-1", 5],
			},
		]);
	});

	it("deleteManualVersion deletes only the requested manual version", async () => {
		const { db, statements } = createRecordingDb();

		await (
			new D1ManualRepository(db) as unknown as {
				deleteManualVersion(input: {
					manualId: ManualId;
					manualVersionNumber: number;
				}): Promise<void>;
			}
		).deleteManualVersion({ manualId, manualVersionNumber: 5 });

		expect(statements).toEqual([
			{
				query:
					"DELETE FROM manual_versions WHERE manual_id = ? AND manual_version_number = ?",
				values: ["manual-1", 5],
			},
		]);
	});
});

describe("D1ManualRepository list methods", () => {
	it.each([
		{
			title: "artifact kinds are parsed back from JSON",
			row: {
				manual_id: "manual-1",
				manual_version_number: 2,
				created_at: "2026-12-23T09:00:00Z",
				artifact_kinds: '["video","document"]',
			},
			expected: {
				manualId: "manual-1",
				manualVersionNumber: 2,
				createdAt: "2026-12-23T09:00:00Z",
				artifactKinds: ["video", "document"],
			},
		},
		{
			title: "an empty artifact kinds array is parsed back to an empty array",
			row: {
				manual_id: "manual-1",
				manual_version_number: 3,
				created_at: "2026-12-23T09:00:00Z",
				artifact_kinds: "[]",
			},
			expected: {
				manualId: "manual-1",
				manualVersionNumber: 3,
				createdAt: "2026-12-23T09:00:00Z",
				artifactKinds: [],
			},
		},
	])(
		"listManualVersionsByManualId maps the stored row: $title",
		async ({ row, expected }) => {
			const { db } = createRecordingDb({ allRows: [row] });

			const versions = await new D1ManualRepository(
				db,
			).listManualVersionsByManualId({
				manualId,
			});

			expect(versions).toEqual([expected]);
		},
	);

	it.each([
		{
			title: "applied time null is kept as null",
			row: {
				manual_id: "manual-1",
				manual_version_number: 2,
				edit_action: "cut",
				start_offset_seconds: 3,
				end_offset_seconds: 9,
				applied_at: null,
			},
			expected: {
				manualId: "manual-1",
				manualVersionNumber: 2,
				editAction: "cut",
				startOffsetSeconds: 3,
				endOffsetSeconds: 9,
				appliedAt: null,
			},
		},
		{
			title: "applied time string is kept as the stored value",
			row: {
				manual_id: "manual-1",
				manual_version_number: 2,
				edit_action: "blackout",
				start_offset_seconds: 3,
				end_offset_seconds: 9,
				applied_at: "2026-12-23T10:00:00Z",
			},
			expected: {
				manualId: "manual-1",
				manualVersionNumber: 2,
				editAction: "blackout",
				startOffsetSeconds: 3,
				endOffsetSeconds: 9,
				appliedAt: "2026-12-23T10:00:00Z",
			},
		},
	])(
		"listVideoEditInstructionsByVersion maps the stored row: $title",
		async ({ row, expected }) => {
			const { db } = createRecordingDb({ allRows: [row] });

			const instructions = await new D1ManualRepository(
				db,
			).listVideoEditInstructionsByVersion({
				manualId,
				manualVersionNumber: 2,
			});

			expect(instructions).toEqual([expected]);
		},
	);

	it("listManualFeedbacksByVersion maps the stored row to the feedback shape", async () => {
		const { db } = createRecordingDb({
			allRows: [
				{
					manual_id: "manual-1",
					manual_version_number: 2,
					author_user_id: "user-1",
					submitted_at: "2026-12-23T09:30:00Z",
					feedback_text: "Looks good",
				},
			],
		});

		const feedbacks = await new D1ManualRepository(
			db,
		).listManualFeedbacksByVersion({
			manualId,
			manualVersionNumber: 2,
		});

		expect(feedbacks).toEqual([
			{
				manualId: "manual-1",
				manualVersionNumber: 2,
				authorUserId: "user-1",
				submittedAt: "2026-12-23T09:30:00Z",
				feedbackText: "Looks good",
			},
		]);
	});
});

describe("D1ManualRepository findManualByWorkId", () => {
	it.each([
		{ title: "voice reuse 1 maps to true", stored: 1, expected: true },
		{ title: "voice reuse 0 maps to false", stored: 0, expected: false },
	])("$title", async ({ stored, expected }) => {
		const { db } = createRecordingDb({
			firstRow: {
				manual_id: "manual-1",
				work_id: "work-1",
				voice_reuse_allowed: stored,
			},
		});

		const manual = await new D1ManualRepository(db).findManualByWorkId({
			workId: "work-1",
		});

		expect(manual).toEqual({
			manualId: "manual-1",
			workId: "work-1",
			voiceReuseAllowed: expected,
		});
	});

	it("returns null when no row is stored for the work id", async () => {
		const { db } = createRecordingDb();

		const manual = await new D1ManualRepository(db).findManualByWorkId({
			workId: "unknown-work",
		});

		expect(manual).toBeNull();
	});
});
