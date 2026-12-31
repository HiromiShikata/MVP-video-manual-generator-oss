const featureFlagExtensions: [string, string][] = [
	["manual", "manual-step-scenes"],
];

export const extendFeatureFlags = (
	featureFlags: string | undefined,
): string => {
	if (!featureFlags) return "";

	const flags = featureFlags.split(",").filter(Boolean);
	const extendedFlags = flags.flatMap((flag) => [
		flag,
		featureFlagExtensions.find(([baseFlag]) => baseFlag === flag)?.[1],
	]);

	return [
		...new Set(extendedFlags.filter((flag): flag is string => Boolean(flag))),
	].join(",");
};
