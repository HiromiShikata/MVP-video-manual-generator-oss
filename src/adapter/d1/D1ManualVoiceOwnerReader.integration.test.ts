import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type PlatformProxy, getPlatformProxy } from "wrangler";
import type { D1Like } from "./D1Like";
import { createD1ManualVoiceOwnerReader } from "./D1ManualVoiceOwnerReader";

const persistDirectory = mkdtempSync(join(tmpdir(), "d1-manual-voice-owner-"));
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
		.bind("tenant-voice-owner", "Voice owner tenant")
		.run();
	for (const [userId, email] of [
		["user-first-recorder", "first@example.test"],
		["user-second-recorder", "second@example.test"],
	])
		await proxy.env.DB.prepare(
			"INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES (?, ?, ?, ?, ?, ?)",
		)
			.bind(userId, "tenant-voice-owner", userId, email, "hash", "active")
			.run();
	await proxy.env.DB.prepare(
		"INSERT INTO work_analyses (work_analysis_id, tenant_id, analyzed_at, analyzed_recording_day_count) VALUES (?, ?, ?, ?)",
	)
		.bind(
			"analysis-voice-owner",
			"tenant-voice-owner",
			"2026-12-25T00:00:00Z",
			3,
		)
		.run();
	await proxy.env.DB.prepare(
		"INSERT INTO works (work_id, work_analysis_id, work_name, daily_occurrence_count, daily_time_spent_seconds) VALUES (?, ?, ?, ?, ?)",
	)
		.bind("work-voice-owner", "analysis-voice-owner", "Voice owner work", 1, 60)
		.run();
	await proxy.env.DB.prepare(
		"INSERT INTO manuals (manual_id, work_id, voice_reuse_allowed) VALUES (?, ?, ?)",
	)
		.bind("manual-voice-owner", "work-voice-owner", 0)
		.run();
	await proxy.env.DB.prepare(
		"INSERT INTO recordings (recording_id, recorder_user_id, started_at, recording_status) VALUES (?, ?, ?, ?)",
	)
		.bind(
			"recording-first",
			"user-first-recorder",
			"2026-12-25T00:00:00Z",
			"saved",
		)
		.run();
	await proxy.env.DB.prepare(
		"INSERT INTO recordings (recording_id, recorder_user_id, started_at, recording_status) VALUES (?, ?, ?, ?)",
	)
		.bind(
			"recording-second",
			"user-second-recorder",
			"2026-12-25T01:00:00Z",
			"saved",
		)
		.run();
	await proxy.env.DB.prepare(
		"INSERT INTO work_occurrences (work_id, recording_id, worker_user_id, start_offset_seconds, end_offset_seconds) VALUES (?, ?, ?, ?, ?), (?, ?, ?, ?, ?)",
	)
		.bind(
			"work-voice-owner",
			"recording-first",
			"user-first-recorder",
			0,
			10,
			"work-voice-owner",
			"recording-second",
			"user-second-recorder",
			0,
			10,
		)
		.run();
});

afterAll(async () => {
	await proxy.dispose();
	rmSync(persistDirectory, { recursive: true, force: true });
});

describe("D1ManualVoiceOwnerReader against local D1", () => {
	it("returns the recorder of the first source recording and null without a source", async () => {
		const reader = createD1ManualVoiceOwnerReader(proxy.env.DB);
		expect(
			await reader.findVoiceOwnerUserId({ manualId: "manual-voice-owner" }),
		).toBe("user-first-recorder");
		expect(
			await reader.findVoiceOwnerUserId({ manualId: "manual-without-source" }),
		).toBeNull();
	});
});
