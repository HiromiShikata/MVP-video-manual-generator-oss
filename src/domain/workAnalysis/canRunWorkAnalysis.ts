export const canRunWorkAnalysis = (recordingDaysJst: string[]): boolean =>
	new Set(recordingDaysJst).size >= 3;
