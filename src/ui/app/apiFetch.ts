export const sessionExpiredEventName = "session-expired";

export class ApiRequestError extends Error {
	readonly status: number;

	constructor(status: number) {
		super(`Request failed with status ${status}`);
		this.name = "ApiRequestError";
		this.status = status;
	}
}

export const apiFetch = async (
	input: RequestInfo | URL,
	init?: RequestInit,
): Promise<Response> =>
	init === undefined ? await fetch(input) : await fetch(input, init);
