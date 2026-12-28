const encoder = new TextEncoder();

const bytesToHex = (bytes: Uint8Array): string =>
	Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

const derive = async (
	password: string,
	salt: Uint8Array,
): Promise<Uint8Array> => {
	const key = await crypto.subtle.importKey(
		"raw",
		encoder.encode(password),
		"PBKDF2",
		false,
		["deriveBits"],
	);
	return new Uint8Array(
		await crypto.subtle.deriveBits(
			{
				name: "PBKDF2",
				salt: Uint8Array.from(salt).buffer,
				iterations: 100_000,
				hash: "SHA-256",
			},
			key,
			256,
		),
	);
};

export const hashPassword = async (password: string): Promise<string> => {
	const salt = crypto.getRandomValues(new Uint8Array(16));
	return `pbkdf2-sha256$100000$${bytesToHex(salt)}$${bytesToHex(await derive(password, salt))}`;
};
