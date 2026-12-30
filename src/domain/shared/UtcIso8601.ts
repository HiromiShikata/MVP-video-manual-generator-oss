export type UtcIso8601 = string & { readonly __brand: "UtcIso8601" };

export const parseUtcIso8601 = (value: string): UtcIso8601 | null =>
	/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)
		? (value as UtcIso8601)
		: null;
