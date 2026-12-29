import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPlatformProxy, type PlatformProxy } from "wrangler";
import type { Manual } from "../../domain/manual/Manual";
import type { ManualVersion } from "../../domain/manual/ManualVersion";
import type { ManualId } from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { D1Like } from "./D1Like";
import { D1ManualRepository } from "./D1ManualRepository";

const persistDirectory = mkdtempSync(join(tmpdir(), "d1-manual-integration-"));
const migrationSql = readFileSync(
	join(process.cwd(), "migrations", "0003_manual.sql"),
	"utf8",
);

type Proxy = PlatformProxy<{ DB: D1Like }>;
let proxy: Proxy;

beforeAll(async () => {
	proxy = await getPlatformProxy<{ DB: D1Like }>({
		environment: "staging",
		persist: { path: persistDirectory },
	});
	const statements = migrationSql
		.split(";")
		.map((statement) => statement.trim())
		.filter((statement) => statement.length > 0);
	for (const statement of statements) {
		await proxy.env.DB.prepare(statement).bind().run();
	}
});

afterAll(async () => {
	await proxy.dispose();
	rmSync(persistDirectory, { recursive: true, force: true });
});

describe("D1ManualRepository against a local D1 database", () => {
	it("round-trips a manual, its versions, feedback and video edit instruction", async () => {
		const repository = new D1ManualRepository(proxy.env.DB);
		const manual: Manual = {
			manualId: "manual-integration-1",
			workId: "work-integration-1",
			voiceReuseAllowed: true,
		};
		await repository.saveManual(manual);
		expect(
			await repository.findManualByWorkId({ workId: "work-integration-1" }),
		).toEqual(manual);
		await repository.updateVoiceReuseAllowed({
			manualId: manual.manualId as ManualId,
			voiceReuseAllowed: false,
		});
		expect(
			await repository.findManualByWorkId({ workId: "work-integration-1" }),
		).toEqual({ ...manual, voiceReuseAllowed: false });

		const version: ManualVersion = {
			manualId: "manual-integration-1" as ManualId,
			manualVersionNumber: 1,
			createdAt: "2026-12-23T10:00:00Z" as UtcIso8601,
			artifactKinds: ["document"],
		};
		await repository.saveManualVersion(version);
		expect(
			await repository.listManualVersionsByManualId({
				manualId: "manual-integration-1" as ManualId,
			}),
		).toEqual([version]);

		await repository.saveManualFeedback({
			manualId: "manual-integration-1",
			manualVersionNumber: 1,
			authorUserId: "user-1",
			submittedAt: "2026-12-23T11:00:00Z",
			feedbackText: "Step 2 needs a screenshot",
		});
		expect(
			await repository.listManualFeedbacksByVersion({
				manualId: "manual-integration-1" as ManualId,
				manualVersionNumber: 1,
			}),
		).toEqual([
			{
				manualId: "manual-integration-1",
				manualVersionNumber: 1,
				authorUserId: "user-1",
				submittedAt: "2026-12-23T11:00:00Z",
				feedbackText: "Step 2 needs a screenshot",
			},
		]);

		await repository.saveVideoEditInstruction({
			manualId: "manual-integration-1" as ManualId,
			manualVersionNumber: 1,
			editAction: "blackout",
			startOffsetSeconds: 3,
			endOffsetSeconds: 9.5,
			appliedAt: null,
		});
		expect(
			await repository.listVideoEditInstructionsByVersion({
				manualId: "manual-integration-1" as ManualId,
				manualVersionNumber: 1,
			}),
		).toEqual([
			{
				manualId: "manual-integration-1",
				manualVersionNumber: 1,
				editAction: "blackout",
				startOffsetSeconds: 3,
				endOffsetSeconds: 9.5,
				appliedAt: null,
			},
		]);
	});

	it("returns null for a work with no manual", async () => {
		const repository = new D1ManualRepository(proxy.env.DB);

		expect(
			await repository.findManualByWorkId({
				workId: "work-missing-integration",
			}),
		).toBeNull();
	});
});
