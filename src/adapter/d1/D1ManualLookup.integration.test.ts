import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type PlatformProxy, getPlatformProxy } from "wrangler";
import type { ManualId } from "../../domain/shared/ids";
import type { D1Like } from "./D1Like";
import { D1ManualLookup } from "./D1ManualLookup";

const persistDirectory = mkdtempSync(join(tmpdir(), "d1-manual-lookup-"));
type Proxy = PlatformProxy<{ DB: D1Like }>;
let proxy: Proxy;

beforeAll(async () => {
	proxy = await getPlatformProxy({
		environment: "staging",
		persist: { path: persistDirectory },
	});
	for (const migrationFile of [
		"0001_schema.sql",
		"0002_work_sharing.sql",
		"0003_recordings.sql",
		"0003_manual.sql",
		"0004_work_analysis.sql",
	]) {
		const sql = readFileSync(
			join(process.cwd(), "migrations", migrationFile),
			"utf8",
		);
		for (const statement of sql
			.split(";")
			.map((value) => value.trim())
			.filter(Boolean))
			await proxy.env.DB.prepare(statement).bind().run();
	}
	await proxy.env.DB.prepare(
		"INSERT INTO tenants (tenant_id, tenant_name) VALUES (?, ?)",
	)
		.bind("tenant-lookup", "Lookup tenant")
		.run();
	for (const [userId, email] of [
		["user-lookup-first", "lookup-first@example.test"],
		["user-lookup-second", "lookup-second@example.test"],
	])
		await proxy.env.DB.prepare(
			"INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES (?, ?, ?, ?, ?, ?)",
		)
			.bind(userId, "tenant-lookup", userId, email, "hash", "active")
			.run();
	await proxy.env.DB.prepare(
		"INSERT INTO work_analyses (work_analysis_id, tenant_id, analyzed_at, analyzed_recording_day_count) VALUES (?, ?, ?, ?)",
	)
		.bind("analysis-lookup", "tenant-lookup", "2026-12-25T00:00:00Z", 3)
		.run();
	for (const workId of ["work-lookup", "work-lookup-without-source"])
		await proxy.env.DB.prepare(
			"INSERT INTO works (work_id, work_analysis_id, work_name, daily_occurrence_count, daily_time_spent_seconds) VALUES (?, ?, ?, ?, ?)",
		)
			.bind(workId, "analysis-lookup", workId, 1, 60)
			.run();
	for (const [manualId, workId] of [
		["manual-lookup", "work-lookup"],
		["manual-lookup-without-source", "work-lookup-without-source"],
	])
		await proxy.env.DB.prepare(
			"INSERT INTO manuals (manual_id, work_id, voice_reuse_allowed) VALUES (?, ?, ?)",
		)
			.bind(manualId, workId, 0)
			.run();
	for (const [recordingId, recorderUserId] of [
		["recording-lookup-first", "user-lookup-first"],
		["recording-lookup-second", "user-lookup-second"],
		["recording-lookup-third", "user-lookup-first"],
	])
		await proxy.env.DB.prepare(
			"INSERT INTO recordings (recording_id, recorder_user_id, started_at, recording_status) VALUES (?, ?, ?, ?)",
		)
			.bind(recordingId, recorderUserId, "2026-12-25T00:00:00Z", "saved")
			.run();
	for (const [recordingId, workerUserId, startOffset] of [
		["recording-lookup-first", "user-lookup-first", 0],
		["recording-lookup-second", "user-lookup-second", 0],
		["recording-lookup-third", "user-lookup-first", 0],
	])
		await proxy.env.DB.prepare(
			"INSERT INTO work_occurrences (work_id, recording_id, worker_user_id, start_offset_seconds, end_offset_seconds) VALUES (?, ?, ?, ?, ?)",
		)
			.bind("work-lookup", recordingId, workerUserId, startOffset, 10)
			.run();
});

afterAll(async () => {
	await proxy.dispose();
	rmSync(persistDirectory, { recursive: true, force: true });
});

describe("D1ManualLookup against local D1", () => {
	it("lists each recorder of a manual's source recordings once", async () => {
		const lookup = new D1ManualLookup(proxy.env.DB);
		const recorderUserIds = await lookup.listManualSourceRecorderUserIds({
			manualId: "manual-lookup" as ManualId,
		});
		expect([...recorderUserIds].sort()).toEqual([
			"user-lookup-first",
			"user-lookup-second",
		]);
	});

	it("returns no recorders for a manual without source occurrences", async () => {
		const lookup = new D1ManualLookup(proxy.env.DB);
		await expect(
			lookup.listManualSourceRecorderUserIds({
				manualId: "manual-lookup-without-source" as ManualId,
			}),
		).resolves.toEqual([]);
	});
});
