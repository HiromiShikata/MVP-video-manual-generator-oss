export const sessionExpiredEventName = "session-expired";

const signInPaths = ["/api/sessions"];

export class ApiRequestError extends Error {
	readonly status: number;

	constructor(status: number) {
		super(`Request failed with status ${status}`);
		this.name = "ApiRequestError";
		this.status = status;
	}
}

const pathnameOf = (input: RequestInfo | URL): string => {
	const raw =
		typeof input === "string"
			? input
			: input instanceof URL
				? input.href
				: input.url;
	return new URL(raw, window.location.origin).pathname;
};

export const apiFetch = async (
	input: RequestInfo | URL,
	init?: RequestInit,
): Promise<Response> => {
	const response =
		init === undefined ? await fetch(input) : await fetch(input, init);
	if (response.status === 401 && !signInPaths.includes(pathnameOf(input)))
		window.dispatchEvent(new Event(sessionExpiredEventName));
	return response;
};
