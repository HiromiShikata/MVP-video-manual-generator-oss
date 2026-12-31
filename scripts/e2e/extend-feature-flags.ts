const featureFlagExtensions: [string, string][] = [
	["manual", "manual-step-scenes"],
	["manual", "manual-regeneration-failure"],
	["recording", "recording-player"],
];

export const extendFeatureFlags = (
	featureFlags: string | undefined,
): string => {
	if (!featureFlags) return "";

	const flags = featureFlags.split(",").filter(Boolean);
	const extendedFlags = flags.flatMap((flag) => [
		flag,
		...featureFlagExtensions
			.filter(([baseFlag]) => baseFlag === flag)
			.map(([, extensionFlag]) => extensionFlag),
	]);

	return [
		...new Set(extendedFlags.filter((flag): flag is string => Boolean(flag))),
	].join(",");
};
