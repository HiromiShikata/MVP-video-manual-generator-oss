export type D1Like = {
	prepare(query: string): {
		bind(...values: unknown[]): {
			run(): Promise<unknown>;
			all<T>(): Promise<{ results: T[] }>;
			first<T>(): Promise<T | null>;
		};
	};
};
