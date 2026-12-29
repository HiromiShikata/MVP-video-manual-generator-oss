import { describe, expect, it, vi } from "vitest";
import type { TenantId, UserId } from "../../domain/shared/ids";
import type { TotpRepository } from "../../domain/totp/TotpRepository";
import type { TotpSecretCipher } from "../../domain/totp/TotpSecretCipher";
import { generateTotpCode } from "../../domain/totp/totp";
import type { User } from "../../domain/user/User";
import { totpLoginChallengeComplete } from "./totpLoginChallengeComplete";

const challengeToken = "challenge-token";
const encryptedSecret = "encrypted-secret";
const issuedSecret = "JBSWY3DPEHPK3PXP";
const otherSecret = "KRUGS4ZANFZSAYJA";
const nowMilliseconds = 1_111_111_110_000;
const now = "2005-03-18T01:58:30.000Z";
const userId = "user-1" as UserId;
const tenantId = "tenant-1" as TenantId;

const user: User = {
	userId,
	tenantId,
	displayName: "Alice",
	loginEmail: "alice@example.invalid",
	roleIds: [],
	userOrganizationPositions: [],
	accountStatus: "active",
};

const setup = (
	overrides: {
		challenge?: boolean;
		consumeChallenge?: boolean;
		enrollmentCodeAccepted?: boolean;
		recentAttempts?: number;
	} = {},
) => {
	const savedEnrollments: unknown[] = [];
	const repository = {
		findChallenge: vi.fn(async () =>
			overrides.challenge === false
				? null
				: {
						challengeHash: "challenge-hash",
						userId,
						step: "totpEnrollment" as const,
						encryptedSecret,
						createdAt: "2005-03-18T01:55:00.000Z" as never,
						enrollmentCodeAcceptedAt:
							overrides.enrollmentCodeAccepted === false
								? null
								: (now as never),
					},
		),
		recordAttempt: vi.fn(async () => undefined),
		countRecentAttempts: vi.fn(async () => overrides.recentAttempts ?? 0),
		consumeTimeStep: vi.fn(async () => true),
		consumeChallenge: vi.fn(async () => overrides.consumeChallenge !== false),
		saveEnrollment: vi.fn(async (enrollment: unknown) => {
			savedEnrollments.push(enrollment);
		}),
	} as unknown as TotpRepository;
	const cipher = {
		decrypt: vi.fn(async () => issuedSecret),
	} as unknown as TotpSecretCipher;
	return { repository, cipher, savedEnrollments };
};

const complete = async (
	code: string,
	overrides: {
		challenge?: boolean;
		consumeChallenge?: boolean;
		enrollmentCodeAccepted?: boolean;
	} = {},
) => {
	const setupResult = setup(overrides);
	const result = await totpLoginChallengeComplete({
		challengeToken,
		code,
		user,
		repository: setupResult.repository,
		cipher: setupResult.cipher,
		nowMilliseconds,
		now,
	});
	return { ...setupResult, result };
};

describe("totpLoginChallengeComplete", () => {
	it.each([
		["no code", async () => ""],
		["wrong code", async () => "000000"],
		[
			"code for another secret",
			async () => generateTotpCode(otherSecret, nowMilliseconds),
		],
	])(
		"rejects enrollment completion with %s",
		async (_caseName, codeFactory) => {
			const { result, savedEnrollments } = await complete(await codeFactory());

			expect(result.kind).not.toBe("success");
			expect(savedEnrollments).toHaveLength(0);
		},
	);

	it("blocks enrollment completion after five recent failed attempts without checking the code", async () => {
		const { repository, cipher, savedEnrollments } = setup({
			recentAttempts: 5,
		});
		const code = await generateTotpCode(issuedSecret, nowMilliseconds);

		const result = await totpLoginChallengeComplete({
			challengeToken,
			code,
			user,
			repository,
			cipher,
			nowMilliseconds,
			now,
		});

		expect(result).toEqual({ kind: "blocked" });
		expect(savedEnrollments).toEqual([]);
		expect(repository.consumeTimeStep).not.toHaveBeenCalled();
	});

	it("rejects enrollment completion when the enrollment code was not accepted", async () => {
		const code = await generateTotpCode(issuedSecret, nowMilliseconds);
		const { result, savedEnrollments } = await complete(code, {
			enrollmentCodeAccepted: false,
		});

		expect(result.kind).toBe("invalidEnrollmentCode");
		expect(savedEnrollments).toHaveLength(0);
	});

	it.each([
		["unknown challenge", { challenge: false }],
		["already used challenge", { consumeChallenge: false }],
	])(
		"rejects enrollment completion with an %s",
		async (_caseName, overrides) => {
			const code = await generateTotpCode(issuedSecret, nowMilliseconds);
			const { result, savedEnrollments } = await complete(code, overrides);

			expect(result.kind).not.toBe("success");
			expect(savedEnrollments).toHaveLength(0);
		},
	);

	it("saves enrollment for a valid code", async () => {
		const code = await generateTotpCode(issuedSecret, nowMilliseconds);
		const { result, savedEnrollments, repository } = await complete(code);

		expect(result.kind).toBe("success");
		expect(savedEnrollments).toHaveLength(1);
		expect(repository.saveEnrollment).toHaveBeenCalledWith(
			expect.objectContaining({ userId, encryptedSecret }),
		);
	});
});
