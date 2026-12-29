const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const decodeBase32 = (value: string): Uint8Array => {
	let bits = "";
	for (const character of value.toUpperCase().replace(/=+$/, "")) {
		const index = alphabet.indexOf(character);
		if (index < 0) throw new Error("Invalid base32 secret");
		bits += index.toString(2).padStart(5, "0");
	}
	const bytes = new Uint8Array(Math.floor(bits.length / 8));
	for (let index = 0; index < bytes.length; index += 1)
		bytes[index] = Number.parseInt(bits.slice(index * 8, index * 8 + 8), 2);
	return bytes;
};
const encodeBase32 = (bytes: Uint8Array): string => {
	let bits = "";
	for (const byte of bytes) bits += byte.toString(2).padStart(8, "0");
	let result = "";
	for (let index = 0; index < bits.length; index += 5)
		result +=
			alphabet[Number.parseInt(bits.slice(index, index + 5).padEnd(5, "0"), 2)];
	return result;
};
export const generateTotpSecret = (): string =>
	encodeBase32(crypto.getRandomValues(new Uint8Array(20)));
export const generateTotpCode = async (
	secretBase32: string,
	timeMilliseconds: number,
): Promise<string> => {
	const counter = BigInt(Math.floor(timeMilliseconds / 30_000));
	const buffer = new ArrayBuffer(8);
	new DataView(buffer).setBigUint64(0, counter);
	const key = await crypto.subtle.importKey(
		"raw",
		decodeBase32(secretBase32) as unknown as BufferSource,
		{ name: "HMAC", hash: "SHA-1" },
		false,
		["sign"],
	);
	const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, buffer));
	const offset = digest[digest.length - 1] & 15;
	const number =
		((digest[offset] & 127) << 24) |
		(digest[offset + 1] << 16) |
		(digest[offset + 2] << 8) |
		digest[offset + 3];
	return String(number % 1000000).padStart(6, "0");
};
export const findMatchingTotpTimeStep = async (
	secretBase32: string,
	code: string,
	timeMilliseconds: number,
): Promise<number | null> => {
	if (!/^\d{6,8}$/.test(code)) return null;
	const current = Math.floor(timeMilliseconds / 30_000);
	for (const step of [current - 1, current, current + 1])
		if ((await generateTotpCode(secretBase32, step * 30_000)) === code)
			return step;
	return null;
};
export const buildTotpAuthUri = (input: {
	issuer: string;
	accountName: string;
	secretBase32: string;
}): string =>
	`otpauth://totp/${encodeURIComponent(`${input.issuer}:${input.accountName}`)}?secret=${input.secretBase32}&issuer=${encodeURIComponent(input.issuer)}`;
