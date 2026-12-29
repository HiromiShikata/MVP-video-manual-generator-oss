type Bucket = {
	list(input: { prefix: string; cursor?: string }): Promise<{
		objects: { key: string }[];
		truncated: boolean;
		cursor?: string;
	}>;
	delete(keys: string[]): Promise<void>;
};
export const createR2TenantObjectDeleter = (bucket: unknown) => ({
	deleteObjectsWithPrefixes: async (prefixes: string[]): Promise<void> => {
		const typed = bucket as Bucket;
		for (const prefix of prefixes) {
			let cursor: string | undefined;
			do {
				const page = await typed.list({
					prefix,
					...(cursor === undefined ? {} : { cursor }),
				});
				for (let index = 0; index < page.objects.length; index += 1000)
					await typed.delete(
						page.objects.slice(index, index + 1000).map((object) => object.key),
					);
				cursor = page.truncated ? page.cursor : undefined;
			} while (cursor !== undefined);
		}
	},
});
