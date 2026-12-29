import type { RequestRateLimiter } from "../../domain/shared/RequestRateLimiter";

export type CloudflareRateLimitBinding = {
	limit: (options: { key: string }) => Promise<{ success: boolean }>;
};

export const createCloudflareRequestRateLimiter = (
	binding: CloudflareRateLimitBinding,
): RequestRateLimiter => ({
	isWithinLimit: async (key) => (await binding.limit({ key })).success,
});
