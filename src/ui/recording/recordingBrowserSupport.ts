export const isRecordingBrowser = (userAgent: string): boolean => {
	if (/Mobile|Android|iPhone|iPad|iPod|OPR\//.test(userAgent)) return false;
	return /Chrome\/|Edg\//.test(userAgent);
};
