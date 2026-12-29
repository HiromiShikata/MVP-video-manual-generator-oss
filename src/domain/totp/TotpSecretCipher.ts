export interface TotpSecretCipher {
	encrypt(secretBase32: string): Promise<string>;
	decrypt(encryptedSecret: string): Promise<string>;
}
