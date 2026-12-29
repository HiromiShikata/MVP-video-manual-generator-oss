export type R2ListLike = {
	list(options: {
		prefix: string;
		cursor?: string;
	}): Promise<{
		objects: { key: string }[];
		truncated: boolean;
		cursor?: string;
	}>;
};

export const listR2ObjectsByPrefix = async (
	bucket: R2ListLike,
	prefix: string,
): Promise<string[]> => {
	const keys: string[] = [];
	let cursor: string | undefined;

	for (;;) {
		const options = cursor === undefined ? { prefix } : { prefix, cursor };
		const page = await bucket.list(options);
		keys.push(...page.objects.map((object) => object.key));
		if (!page.truncated) return keys;
		cursor = page.cursor;
	}
};
