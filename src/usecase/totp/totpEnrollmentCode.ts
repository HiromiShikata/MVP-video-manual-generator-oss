import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { TenantId, UserId } from "../../domain/shared/ids";
import type { TotpRepository } from "../../domain/totp/TotpRepository";

const hash = async (value: string) =>
	Array.from(
		new Uint8Array(
			await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
		),
		(byte) => byte.toString(16).padStart(2, "0"),
	).join("");
const normalize = (value: string) =>
	value.trim().toUpperCase().replace(/[-\s]/g, "");
export const enrollmentCodeHash = (value: string) => hash(normalize(value));
export const generateEnrollmentCode = () => {
	const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
	return Array.from(
		crypto.getRandomValues(new Uint8Array(10)),
		(byte) => alphabet[byte % alphabet.length],
	).join("");
};
export const issueEnrollmentCode = async (input: {
	repository: TotpRepository;
	userId: UserId;
	tenantId: TenantId;
	now: UtcIso8601;
}) => {
	const code = generateEnrollmentCode();
	await input.repository.issueEnrollmentCode({
		userId: input.userId,
		tenantId: input.tenantId,
		codeHash: await enrollmentCodeHash(code),
		expiresAt: new Date(
			Date.parse(input.now) + 24 * 60 * 60 * 1000,
		).toISOString() as UtcIso8601,
	});
	return code;
};
