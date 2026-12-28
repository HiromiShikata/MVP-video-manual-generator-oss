export const tokenHash = async (token: string): Promise<string> =>
	Array.from(
		new Uint8Array(
			await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)),
		),
		(byte) => byte.toString(16).padStart(2, "0"),
	).join("");

export const tokenFrom = (request: Request): string | null =>
	request.headers.get("cookie")?.match(/(?:^|;\s*)session=([^;]+)/)?.[1] ??
	null;
