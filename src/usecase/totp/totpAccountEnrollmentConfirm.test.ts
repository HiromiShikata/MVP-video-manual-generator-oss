import { describe, expect, it, vi } from "vitest";
import type { TenantId, UserId } from "../../domain/shared/ids";
import type { TotpRepository } from "../../domain/totp/TotpRepository";
import type { TotpSecretCipher } from "../../domain/totp/TotpSecretCipher";
import { generateTotpCode } from "../../domain/totp/totp";
import { totpAccountEnrollmentConfirm } from "./totpAccountEnrollmentConfirm";

const issuedSecret = "JBSWY3DPEHPK3PXP";
const nowMilliseconds = 1_111_111_110_000;
const now = "2005-03-18T01:58:30.000Z";
const userId = "user-1" as UserId;
const tenantId = "tenant-1" as TenantId;

const setup = (overrides: { recentAttempts?: number } = {}) => {
	const repository = {
		countRecentAttempts: vi.fn(async () => overrides.recentAttempts ?? 0),
		findPendingEnrollment: vi.fn(async () => ({
			challengeHash: "challenge-hash",
			userId,
			tenantId,
			step: "totpEnrollment" as const,
			encryptedSecret: "encrypted-secret",
			createdAt: now as never,
			enrollmentCodeAcceptedAt: now as never,
		})),
		consumeTimeStep: vi.fn(async () => true),
		consumeChallenge: vi.fn(async () => true),
		recordAttempt: vi.fn(async () => undefined),
		saveEnrollment: vi.fn(async () => undefined),
	};
	const cipher = {
		decrypt: vi.fn(async () => issuedSecret),
		encrypt: vi.fn(async () => "encrypted-secret"),
	} as unknown as TotpSecretCipher;
	return {
		repository,
		input: {
			userId,
			repository: repository as unknown as TotpRepository,
			cipher,
			nowMilliseconds,
			now,
		},
	};
};

describe("totpAccountEnrollmentConfirm", () => {
	it("blocks confirmation without checking the code once the attempt limit is reached", async () => {
		const { repository, input } = setup({ recentAttempts: 5 });
		const code = await generateTotpCode(issuedSecret, nowMilliseconds);

		const result = await totpAccountEnrollmentConfirm({ ...input, code });

		expect(result).toEqual({ kind: "blocked" });
		expect(repository.findPendingEnrollment).not.toHaveBeenCalled();
		expect(repository.saveEnrollment).not.toHaveBeenCalled();
	});

	it("records an attempt and rejects a wrong code", async () => {
		const { repository, input } = setup();

		const result = await totpAccountEnrollmentConfirm({
			...input,
			code: "000000",
		});

		expect(result).toEqual({ kind: "invalid" });
		expect(repository.recordAttempt).toHaveBeenCalledOnce();
		expect(repository.saveEnrollment).not.toHaveBeenCalled();
	});

	it("saves the enrollment and returns recovery codes for a valid code", async () => {
		const { repository, input } = setup();
		const code = await generateTotpCode(issuedSecret, nowMilliseconds);

		const result = await totpAccountEnrollmentConfirm({ ...input, code });

		expect(result.kind).toBe("confirmed");
		expect(repository.recordAttempt).not.toHaveBeenCalled();
		expect(repository.saveEnrollment).toHaveBeenCalledOnce();
	});
});
