import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type PlatformProxy, getPlatformProxy } from "wrangler";
import type { R2Like } from "./R2ManualDocumentStore";
import { createR2TenantObjectDeleter } from "./R2TenantObjectDeleter";

const persistDirectory = mkdtempSync(join(tmpdir(), "r2-tenant-delete-"));
type R2Bucket = R2Like & {
	list(input: { prefix: string; cursor?: string }): Promise<{
		objects: { key: string }[];
		truncated: boolean;
		cursor?: string;
	}>;
	delete(keys: string[]): Promise<void>;
};
let proxy: PlatformProxy<{ RECORDINGS: R2Bucket }>;
beforeAll(async () => {
	proxy = await getPlatformProxy<{ RECORDINGS: R2Bucket }>({
		environment: "staging",
		persist: { path: persistDirectory },
	});
});
afterAll(async () => {
	await proxy.dispose();
	rmSync(persistDirectory, { recursive: true, force: true });
});

describe("R2TenantObjectDeleter against local R2", () => {
	it("deletes all objects under requested prefixes and keeps other tenants", async () => {
		for (const key of [
			"recordings/A1/a.webm",
			"recordings/A1/frames/000000.jpg",
			"recordings/B1/b.webm",
			"manuals/A2/versions/1/document.json",
			"manuals/B2/versions/1/document.json",
		])
			await proxy.env.RECORDINGS.put(key, "body");
		await createR2TenantObjectDeleter(
			proxy.env.RECORDINGS,
		).deleteObjectsWithPrefixes(["recordings/A1/", "manuals/A2/"]);
		for (const key of [
			"recordings/A1/a.webm",
			"recordings/A1/frames/000000.jpg",
			"manuals/A2/versions/1/document.json",
		])
			expect(await proxy.env.RECORDINGS.get(key)).toBeNull();
		for (const key of [
			"recordings/B1/b.webm",
			"manuals/B2/versions/1/document.json",
		])
			expect(await proxy.env.RECORDINGS.get(key)).not.toBeNull();
	});

	it("deletes more than one thousand keys", async () => {
		for (let index = 0; index < 1001; index += 1)
			await proxy.env.RECORDINGS.put(`recordings/A1/${index}.webm`, "x");
		await createR2TenantObjectDeleter(
			proxy.env.RECORDINGS,
		).deleteObjectsWithPrefixes(["recordings/A1/"]);
		expect(
			(await proxy.env.RECORDINGS.list({ prefix: "recordings/A1/" })).objects,
		).toHaveLength(0);
	});
});
