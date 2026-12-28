import { describe, expect, it } from "vitest";
import {
	findD1DatabaseIdByName,
	hasR2BucketNamed,
	planResourceCreation,
} from "./resource-lookup";

describe("findD1DatabaseIdByName", () => {
	it.each([
		{
			list: JSON.stringify([{ name: "staging-database", uuid: "staging-id" }]),
			name: "staging-database",
			expected: "staging-id",
		},
		{
			list: JSON.stringify([
				{ name: "other-database", uuid: "other-id" },
				{ name: "staging-database", uuid: "staging-id" },
			]),
			name: "staging-database",
			expected: "staging-id",
		},
		{
			list: JSON.stringify([{ name: "other-database", uuid: "other-id" }]),
			name: "staging-database",
			expected: null,
		},
		{
			list: '[{"name":"staging-database"}]',
			name: "staging-database",
			expected: null,
		},
		{ list: "not-json", name: "staging-database", expected: null },
	])("returns $expected for $list", ({ list, name, expected }) => {
		expect(findD1DatabaseIdByName(list, name)).toBe(expected);
	});
});

describe("hasR2BucketNamed", () => {
	it.each([
		{
			list: "mvp-vmg-v2-staging-recordings\n",
			name: "mvp-vmg-v2-staging-recordings",
			expected: true,
		},
		{
			list: "mvp-vmg-v2-staging-recordings-old\n",
			name: "mvp-vmg-v2-staging-recordings",
			expected: false,
		},
		{
			list: "│ mvp-vmg-v2-staging-recordings │ 2025-01-01 │",
			name: "mvp-vmg-v2-staging-recordings",
			expected: true,
		},
		{
			list: "not-json",
			name: "mvp-vmg-v2-staging-recordings",
			expected: false,
		},
	])("returns $expected for $list", ({ list, name, expected }) => {
		expect(hasR2BucketNamed(list, name)).toBe(expected);
	});
});

describe("planResourceCreation", () => {
	it.each([
		{
			existing: { d1: "staging-id", r2: true },
			expected: { d1: null, r2: null },
		},
		{
			existing: { d1: null, r2: false },
			expected: { d1: "create", r2: "create" },
		},
		{
			existing: { d1: "staging-id", r2: false },
			expected: { d1: null, r2: "create" },
		},
	])("plans creation for $existing", ({ existing, expected }) => {
		expect(
			planResourceCreation(existing, {
				d1: "staging-database",
				r2: "staging-bucket",
			}),
		).toEqual(expected);
	});
});
