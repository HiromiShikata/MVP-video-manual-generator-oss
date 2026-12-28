export type ResourceCreationPlan = {
	d1: "create" | null;
	r2: "create" | null;
};

export function findD1DatabaseIdByName(
	listJson: unknown,
	name: string,
): string | null {
	if (typeof listJson !== "string") return null;

	try {
		const parsed: unknown = JSON.parse(listJson);
		if (!Array.isArray(parsed)) return null;
		const database = parsed.find(
			(entry): entry is { name: unknown; uuid: unknown } =>
				typeof entry === "object" &&
				entry !== null &&
				"name" in entry &&
				"uuid" in entry &&
				entry.name === name,
		);
		return typeof database?.uuid === "string" ? database.uuid : null;
	} catch {
		return null;
	}
}

export function hasR2BucketNamed(listText: string, name: string): boolean {
	return listText.split(/\r?\n/).some((line) =>
		line
			.split(/\s+/)
			.map((token) => token.replace(/^[│|]+|[│|]+$/g, ""))
			.some((token) => token === name),
	);
}

export function planResourceCreation(
	existing: { d1: string | null; r2: boolean },
	names: { d1: string; r2: string },
): ResourceCreationPlan {
	if (!names.d1 || !names.r2)
		throw new Error("Resource names must not be empty");
	return {
		d1: existing.d1 === null ? "create" : null,
		r2: existing.r2 ? null : "create",
	};
}
