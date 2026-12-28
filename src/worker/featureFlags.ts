export const parseFeatureFlags = (
	value: string | undefined,
): ReadonlySet<string> =>
	new Set(
		(value ?? "")
			.split(",")
			.map((name) => name.trim())
			.filter((name) => name !== ""),
	);

export const isFeatureFlagEnabled = (
	enabledFlags: ReadonlySet<string>,
	flagName: string,
): boolean => enabledFlags.has(flagName);
