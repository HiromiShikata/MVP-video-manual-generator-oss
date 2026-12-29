const bytesToHex = (bytes: Uint8Array): string =>
	Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const hash = async (value: string): Promise<string> =>
	bytesToHex(
		new Uint8Array(
			await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
		),
	);
export const createPasswordResetToken = (): string =>
	bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
export const hashOneTimeToken = (rawToken: string): Promise<string> =>
	hash(rawToken);
export const hashEmailAddress = (loginEmail: string): Promise<string> =>
	hash(loginEmail.trim().toLowerCase());
