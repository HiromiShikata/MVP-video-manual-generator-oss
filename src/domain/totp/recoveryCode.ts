export const generateRecoveryCodes = (): string[] => {
	const codes = new Set<string>();
	while (codes.size < 10) {
		const bytes = crypto.getRandomValues(new Uint8Array(10));
		const value = Array.from(bytes, (byte) => byte.toString(36))
			.join("")
			.slice(0, 10)
			.padEnd(10, "0");
		codes.add(`${value.slice(0, 5)}-${value.slice(5)}`);
	}
	return [...codes];
};
export const hashRecoveryCode = async (code: string): Promise<string> => {
	const normalized = code.replace(/[\s-]/g, "").toLowerCase();
	const digest = new Uint8Array(
		await crypto.subtle.digest("SHA-256", new TextEncoder().encode(normalized)),
	);
	return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join(
		"",
	);
};
