import type { D1Database, D1Statement } from "./D1Database";

type FakeRows =
	| Record<string, unknown>[]
	| ((values: unknown[]) => Record<string, unknown>[]);

export const fakeD1Database = (
	rowsByQuery: Record<string, FakeRows> = {},
): D1Database => {
	const rowsFor = (query: string, values: unknown[]) => {
		const rows = rowsByQuery[query] ?? [];
		return typeof rows === "function" ? rows(values) : rows;
	};
	return {
		prepare(query: string): D1Statement {
			let values: unknown[] = [];
			const statement: D1Statement = {
				bind: (...bound) => {
					values = bound;
					return statement;
				},
				first: async <T>() =>
					(rowsFor(query, values)[0] as T | undefined) ?? null,
				all: async <T>() => ({ results: rowsFor(query, values) as T[] }),
				run: async () => undefined,
			};
			return statement;
		},
	} as unknown as D1Database;
};
