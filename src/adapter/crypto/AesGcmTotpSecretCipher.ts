import type { TotpSecretCipher } from "../../domain/totp/TotpSecretCipher";
const decode = (value: string): Uint8Array =>
	Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
const encode = (value: Uint8Array): string =>
	btoa(String.fromCharCode(...value));
export class AesGcmTotpSecretCipher implements TotpSecretCipher {
	private readonly keyPromise: Promise<CryptoKey>;
	constructor(keyBase64: string) {
		const bytes = decode(keyBase64);
		if (bytes.length !== 32)
			throw new Error("TOTP_ENCRYPTION_KEY must be 32 bytes");
		this.keyPromise = crypto.subtle.importKey(
			"raw",
			bytes as unknown as BufferSource,
			"AES-GCM",
			false,
			["encrypt", "decrypt"],
		);
	}
	async encrypt(secretBase32: string) {
		const nonce = crypto.getRandomValues(new Uint8Array(12));
		const encrypted = new Uint8Array(
			await crypto.subtle.encrypt(
				{ name: "AES-GCM", iv: nonce as unknown as BufferSource },
				await this.keyPromise,
				new TextEncoder().encode(secretBase32),
			),
		);
		return `${encode(nonce)}:${encode(encrypted)}`;
	}
	async decrypt(encryptedSecret: string) {
		const [nonce, value] = encryptedSecret.split(":");
		if (!nonce || !value) throw new Error("Invalid encrypted TOTP secret");
		const plain = await crypto.subtle.decrypt(
			{ name: "AES-GCM", iv: decode(nonce) as unknown as BufferSource },
			await this.keyPromise,
			decode(value) as unknown as BufferSource,
		);
		return new TextDecoder().decode(plain);
	}
}
