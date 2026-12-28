export const calculateWorkingTimeSharePercent = (
	workSeconds: number,
	totalSeconds: number,
): number => {
	if (totalSeconds <= 0 || workSeconds <= 0) return 0;
	return Math.min(100, Math.floor((workSeconds / totalSeconds) * 100));
};
