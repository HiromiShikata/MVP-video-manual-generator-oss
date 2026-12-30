export const normalizeNameForMatch = (name: string): string =>
	name.normalize("NFKC").trim();
