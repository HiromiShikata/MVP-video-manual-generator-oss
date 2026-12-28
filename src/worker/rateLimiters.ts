import {
	type CloudflareRateLimitBinding,
	createCloudflareRequestRateLimiter,
} from "../adapter/ratelimit/CloudflareRateLimitBinding";
import type { RequestRateLimiter } from "../domain/shared/RequestRateLimiter";
import type { WorkerEnvironment } from "./environment";

const configuredOrUnconfigured = (
	bindingName: string,
	binding: CloudflareRateLimitBinding | undefined,
): RequestRateLimiter =>
	binding === undefined
		? {
				isWithinLimit: async () => {
					throw new Error(
						`rate limit binding ${bindingName} is not configured`,
					);
				},
			}
		: createCloudflareRequestRateLimiter(binding);

export const loginAttemptRateLimitersFrom = (
	environment: WorkerEnvironment,
):
	| {
			byAddressAndEmail: RequestRateLimiter;
			byAddress: RequestRateLimiter;
	  }
	| undefined => {
	const isRequired = environment.RATE_LIMIT_REQUIRED === "true";
	if (
		!isRequired &&
		environment.LOGIN_ATTEMPT_BY_ADDRESS_AND_EMAIL_RATE_LIMIT === undefined &&
		environment.LOGIN_ATTEMPT_BY_ADDRESS_RATE_LIMIT === undefined
	)
		return undefined;
	return {
		byAddressAndEmail: configuredOrUnconfigured(
			"LOGIN_ATTEMPT_BY_ADDRESS_AND_EMAIL_RATE_LIMIT",
			environment.LOGIN_ATTEMPT_BY_ADDRESS_AND_EMAIL_RATE_LIMIT,
		),
		byAddress: configuredOrUnconfigured(
			"LOGIN_ATTEMPT_BY_ADDRESS_RATE_LIMIT",
			environment.LOGIN_ATTEMPT_BY_ADDRESS_RATE_LIMIT,
		),
	};
};

export const sharingMessageRateLimiterFrom = (
	environment: WorkerEnvironment,
): RequestRateLimiter | undefined => {
	if (
		environment.RATE_LIMIT_REQUIRED !== "true" &&
		environment.SHARING_MESSAGE_RATE_LIMIT === undefined
	)
		return undefined;
	return configuredOrUnconfigured(
		"SHARING_MESSAGE_RATE_LIMIT",
		environment.SHARING_MESSAGE_RATE_LIMIT,
	);
};
