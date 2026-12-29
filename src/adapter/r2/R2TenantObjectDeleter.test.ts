import { describe, expect, it } from "vitest";
import { createR2TenantObjectDeleter } from "./R2TenantObjectDeleter";

const createInMemoryBucket = (keys: string[]) => {
	const stored = new Set(keys);
	const deleteCalls: number[] = [];
	const bucket = {
		list: async (input: { prefix: string; cursor?: string }) => {
			const matching = [...stored]
				.filter((key) => key.startsWith(input.prefix))
				.filter((key) => input.cursor === undefined || key > input.cursor)
				.sort();
			const page = matching.slice(0, 1000);
			const truncated = matching.length > 1000;
			return {
				objects: page.map((key) => ({ key })),
				truncated,
				...(truncated ? { cursor: page[page.length - 1] } : {}),
			};
		},
		delete: async (targetKeys: string[]) => {
			deleteCalls.push(targetKeys.length);
			for (const key of targetKeys) stored.delete(key);
		},
	};
	return { bucket, stored, deleteCalls };
};

describe("createR2TenantObjectDeleter", () => {
	it("deletes every page and every batch of more than one thousand keys and keeps other prefixes", async () => {
		const tenantKeys = Array.from(
			{ length: 2001 },
			(_, index) => `recordings/A1/${index}.webm`,
		);
		const { bucket, stored, deleteCalls } = createInMemoryBucket([
			...tenantKeys,
			"recordings/B1/b.webm",
		]);
		await createR2TenantObjectDeleter(bucket).deleteObjectsWithPrefixes([
			"recordings/A1/",
		]);
		expect([...stored]).toEqual(["recordings/B1/b.webm"]);
		expect(deleteCalls).toEqual([1000, 1000, 1]);
	});
});
