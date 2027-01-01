import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPlatformProxy, type PlatformProxy } from "wrangler";
import type { ManualDocument } from "../../domain/manual/createManualDocument";
import type { ManualId, RecordingId } from "../../domain/shared/ids";
import type { R2Like } from "./R2ManualDocumentStore";
import { R2ManualDocumentStore } from "./R2ManualDocumentStore";

const persistDirectory = mkdtempSync(join(tmpdir(), "r2-manual-integration-"));

type Proxy = PlatformProxy<{ RECORDINGS: R2Like }>;
let proxy: Proxy;

beforeAll(async () => {
	proxy = await getPlatformProxy<{ RECORDINGS: R2Like }>({
		environment: "staging",
		persist: { path: persistDirectory },
	});
});

afterAll(async () => {
	await proxy.dispose();
	rmSync(persistDirectory, { recursive: true, force: true });
});

describe("R2ManualDocumentStore against a local R2 bucket", () => {
	it("stores a document and reads the same document back", async () => {
		const store = new R2ManualDocumentStore(proxy.env.RECORDINGS);
		const manualId = "manual-r2-integration" as ManualId;
		const document: ManualDocument = {
			manualId,
			manualVersionNumber: 1,
			prerequisites: ["Sign in"],
			completionCriteria: "Saved",
			steps: [
				{
					stepNumber: 1,
					heading: "Click save",
					instruction: "Click save",
					sceneRecordingId: "recording-r2" as RecordingId,
					sceneRecordingOffsetSeconds: 12,
				},
			],
		};

		await store.saveManualDocument({
			manualId,
			manualVersionNumber: 1,
			document,
		});

		expect(
			await store.findManualDocument({ manualId, manualVersionNumber: 1 }),
		).toEqual(document);
	});

	it("reads a step saved without a heading back with heading null", async () => {
		const store = new R2ManualDocumentStore(proxy.env.RECORDINGS);
		const manualId = "manual-r2-integration-without-heading" as ManualId;
		const stepWithoutHeading = {
			stepNumber: 1,
			instruction: "Click save",
			sceneRecordingId: "recording-r2-without-heading" as RecordingId,
			sceneRecordingOffsetSeconds: 12,
		};
		const document: ManualDocument = {
			manualId,
			manualVersionNumber: 1,
			prerequisites: ["Sign in"],
			completionCriteria: "Saved",
			steps: [stepWithoutHeading],
		};

		await store.saveManualDocument({
			manualId,
			manualVersionNumber: 1,
			document,
		});

		expect(
			await store.findManualDocument({ manualId, manualVersionNumber: 1 }),
		).toEqual({
			...document,
			steps: [{ ...stepWithoutHeading, heading: null }],
		});
	});

	it("returns null for a version that was never stored", async () => {
		const store = new R2ManualDocumentStore(proxy.env.RECORDINGS);

		expect(
			await store.findManualDocument({
				manualId: "manual-r2-missing" as ManualId,
				manualVersionNumber: 1,
			}),
		).toBeNull();
	});
});
