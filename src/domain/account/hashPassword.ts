const encoder = new TextEncoder();

const bytesToHex = (bytes: Uint8Array): string =>
	Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

const hexToBytes = (hex: string): Uint8Array | null => {
	if (!/^[0-9a-f]+$/.test(hex) || hex.length % 2 !== 0) return null;
	const bytes = new Uint8Array(hex.length / 2);
	for (let index = 0; index < bytes.length; index += 1)
		bytes[index] = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16);
	return bytes;
};

const derive = async (
	password: string,
	salt: Uint8Array,
): Promise<Uint8Array> => {
	const cryptoKey = await crypto.subtle.importKey(
		"raw",
		encoder.encode(password),
		"PBKDF2",
		false,
		["deriveBits"],
	);
	const bits = await crypto.subtle.deriveBits(
		{
			name: "PBKDF2",
			salt: Uint8Array.from(salt).buffer,
			iterations: 100_000,
			hash: "SHA-256",
		},
		cryptoKey,
		256,
	);
	return new Uint8Array(bits);
};

export const hashPassword = async (password: string): Promise<string> => {
	const salt = crypto.getRandomValues(new Uint8Array(16));
	const digest = await derive(password, salt);
	return `pbkdf2-sha256$100000$${bytesToHex(salt)}$${bytesToHex(digest)}`;
};

export const verifyPassword = async (input: {
	password: string;
	passwordHash: string;
}): Promise<boolean> => {
	const parts = input.passwordHash.split("$");
	if (
		parts.length !== 4 ||
		parts[0] !== "pbkdf2-sha256" ||
		parts[1] !== "100000"
	)
		return false;
	const salt = hexToBytes(parts[2]);
	const expected = hexToBytes(parts[3]);
	if (salt === null || expected === null) return false;
	const actual = await derive(input.password, salt);
	if (actual.length !== expected.length) return false;
	let difference = 0;
	for (let index = 0; index < actual.length; index += 1)
		difference |= actual[index] ^ expected[index];
	return difference === 0;
};
