export type RequestRateLimiter = {
	isWithinLimit: (key: string) => Promise<boolean>;
};
