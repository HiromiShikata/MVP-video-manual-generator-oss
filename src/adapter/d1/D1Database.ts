export type D1Result<T> = { results: T[] };
export type D1Statement = {
	bind(...values: unknown[]): D1Statement;
	first<T>(): Promise<T | null>;
	all<T>(): Promise<D1Result<T>>;
	run(): Promise<unknown>;
};
export type D1Database = {
	prepare(query: string): D1Statement;
	batch?(statements: D1Statement[]): Promise<unknown[]>;
};
