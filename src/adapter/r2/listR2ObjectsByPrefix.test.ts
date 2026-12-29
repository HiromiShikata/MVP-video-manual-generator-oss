import { describe, expect, it } from "vitest";
import {
	type R2ListLike,
	listR2ObjectsByPrefix,
} from "./listR2ObjectsByPrefix";

type Page = Awaited<ReturnType<R2ListLike["list"]>>;
type TestCase = {
	name: string;
	prefix: string;
	pages: Record<string, Page>;
	expectedKeys: string[];
	expectedCursors: (string | undefined)[];
};

class FakeR2Bucket implements R2ListLike {
	readonly calls: { prefix: string; cursor?: string }[] = [];

	constructor(private readonly pages: Record<string, Page>) {}

	async list(options: { prefix: string; cursor?: string }): Promise<Page> {
		this.calls.push(options);
		return (
			this.pages[options.cursor ?? "first"] ?? { objects: [], truncated: false }
		);
	}
}

describe("listR2ObjectsByPrefix", () => {
	it.each<TestCase>([
		{
			name: "returns one page without truncation",
			prefix: "tenants/t1/",
			pages: {
				first: {
					objects: [{ key: "tenants/t1/a" }, { key: "tenants/t1/b" }],
					truncated: false,
				},
			},
			expectedKeys: ["tenants/t1/a", "tenants/t1/b"],
			expectedCursors: [undefined],
		},
		{
			name: "returns keys from all three pages in order",
			prefix: "tenants/t1/",
			pages: {
				first: {
					objects: [{ key: "tenants/t1/a" }],
					truncated: true,
					cursor: "c1",
				},
				c1: {
					objects: [{ key: "tenants/t1/b" }],
					truncated: true,
					cursor: "c2",
				},
				c2: { objects: [{ key: "tenants/t1/c" }], truncated: false },
			},
			expectedKeys: ["tenants/t1/a", "tenants/t1/b", "tenants/t1/c"],
			expectedCursors: [undefined, "c1", "c2"],
		},
		{
			name: "returns an empty array for an empty bucket",
			prefix: "tenants/t1/",
			pages: { first: { objects: [], truncated: false } },
			expectedKeys: [],
			expectedCursors: [undefined],
		},
		{
			name: "returns a match found on the second page",
			prefix: "tenants/t1/",
			pages: {
				first: { objects: [], truncated: true, cursor: "c1" },
				c1: { objects: [{ key: "tenants/t1/late" }], truncated: false },
			},
			expectedKeys: ["tenants/t1/late"],
			expectedCursors: [undefined, "c1"],
		},
	])("$name", async ({ prefix, pages, expectedKeys, expectedCursors }) => {
		const bucket = new FakeR2Bucket(pages);

		expect(await listR2ObjectsByPrefix(bucket, prefix)).toEqual(expectedKeys);
		expect(bucket.calls.map(({ cursor }) => cursor)).toEqual(expectedCursors);
		expect(
			bucket.calls.every(({ prefix: calledPrefix }) => calledPrefix === prefix),
		).toBe(true);
	});
});
