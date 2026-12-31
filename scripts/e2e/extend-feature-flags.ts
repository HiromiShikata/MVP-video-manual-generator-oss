const featureFlagExtensions: Record<string, string> = {
	manual: "manual-step-scenes",
};

export const extendFeatureFlags = (
	featureFlags: string | undefined,
): string => {
	if (!featureFlags) return "";

	const flags = featureFlags.split(",").filter(Boolean);
	const extendedFlags = flags.flatMap((flag) => [
		flag,
		featureFlagExtensions[flag],
	]);

	return [
		...new Set(extendedFlags.filter((flag): flag is string => Boolean(flag))),
	].join(",");
};
