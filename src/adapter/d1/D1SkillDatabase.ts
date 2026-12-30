export type D1SkillStatement = {
	bind(...values: unknown[]): D1SkillStatement;
	run(): Promise<unknown>;
	all<T>(): Promise<{ results: T[] }>;
	first<T>(): Promise<T | null>;
};

export type D1SkillDatabase = {
	prepare(query: string): D1SkillStatement;
	batch(statements: D1SkillStatement[]): Promise<unknown[]>;
};

/** D1 limits the number of bound parameters in one statement. */
export const maximumBoundParameterCount = 90;

export const chunk = <T>(values: readonly T[], size: number): T[][] => {
	const chunks: T[][] = [];
	for (let index = 0; index < values.length; index += size)
		chunks.push(values.slice(index, index + size));
	return chunks;
};
