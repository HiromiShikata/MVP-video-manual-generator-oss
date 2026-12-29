import type { TotpRepository } from "../../../domain/totp/TotpRepository";
import type { TotpSecretCipher } from "../../../domain/totp/TotpSecretCipher";
import { buildTotpAuthUri } from "../../../domain/totp/totp";
import type { User } from "../../../domain/user/User";
import { totpAccountEnrollmentConfirm } from "../../../usecase/totp/totpAccountEnrollmentConfirm";
import { totpAccountEnrollmentCreate } from "../../../usecase/totp/totpAccountEnrollmentCreate";
import { totpAccountEnrollmentDelete } from "../../../usecase/totp/totpAccountEnrollmentDelete";
import {
	enrollmentCodeHash,
	issueEnrollmentCode,
} from "../../../usecase/totp/totpEnrollmentCode";
import { totpLoginChallengeComplete } from "../../../usecase/totp/totpLoginChallengeComplete";
import { totpTenantSecurityUpdate } from "../../../usecase/totp/totpTenantSecurityUpdate";
import { AesGcmTotpSecretCipher } from "../../crypto/AesGcmTotpSecretCipher";
import type { D1Database } from "../../d1/D1Database";
import { D1TotpRepository } from "../../d1/D1TotpRepository";

const paths = [
	"/api/sessions/totp",
	"/api/sessions/totp/enrollment",
	"/api/me/totp",
	"/api/me/totp/enrollment",
	"/api/tenant/security",
	"/api/tenant/security/enrollment-codes",
];
const json = (body: unknown, status = 200) => Response.json(body, { status });
const body = async (request: Request) => {
	try {
		const value: unknown = await request.json();
		return typeof value === "object" && value !== null
			? (value as Record<string, unknown>)
			: null;
	} catch {
		return null;
	}
};

export type TotpEndpointDependencies = {
	enabled: boolean;
	database: D1Database;
	encryptionKey?: string;
	viewerResolver: (request: Request) => Promise<User | null>;
	userRepository: { findUserById(userId: string): Promise<User | null> };
	roleRepository: {
		listRoles(input: { tenantId: null }): Promise<
			Array<{ roleId?: string; roleKind: string }>
		>;
	};
	now: () => string;
	issueSession(user: User): Promise<Response>;
};

export const handleTotpRequest = async (
	request: Request,
	dependencies: TotpEndpointDependencies,
): Promise<Response | null> => {
	const pathname = new URL(request.url).pathname;
	if (!paths.includes(pathname) || !dependencies.enabled) return null;
	if (dependencies.encryptionKey === undefined)
		return new Response(null, { status: 500 });
	const repository: TotpRepository = new D1TotpRepository(
		dependencies.database,
	);
	const cipher: TotpSecretCipher = new AesGcmTotpSecretCipher(
		dependencies.encryptionKey,
	);
	const now = dependencies.now();
	if (pathname === "/api/sessions/totp") {
		const input = await body(request);
		if (
			input === null ||
			typeof input.challengeToken !== "string" ||
			typeof input.code !== "string"
		)
			return json({ error: "invalidRequest" }, 400);
		const challenge = await repository.findChallenge(
			await (async (value) =>
				Array.from(
					new Uint8Array(
						await crypto.subtle.digest(
							"SHA-256",
							new TextEncoder().encode(value),
						),
					),
					(byte) => byte.toString(16).padStart(2, "0"),
				).join(""))(input.challengeToken),
		);
		if (challenge === null)
			return json({ error: "loginChallengeExpired" }, 401);
		const user = await dependencies.userRepository.findUserById(
			challenge.userId,
		);
		if (user === null || user.accountStatus !== "active")
			return json({ error: "invalidCredentials" }, 401);
		const result = await totpLoginChallengeComplete({
			challengeToken: input.challengeToken,
			user,
			code: input.code,
			repository,
			cipher,
			nowMilliseconds: Date.parse(now),
			now,
		});
		if (result.kind === "expired")
			return json({ error: "loginChallengeExpired" }, 401);
		if (result.kind === "blocked")
			return json({ error: "tooManyTotpAttempts" }, 429);
		if (result.kind === "invalid")
			return json({ error: "invalidTotpCode" }, 401);
		if (result.kind === "invalidEnrollmentCode")
			return json({ error: "invalidEnrollmentCode" }, 401);
		const response = await dependencies.issueSession(user);
		if (result.recoveryCodes.length === 0) return response;
		return new Response(
			JSON.stringify({ recoveryCodes: result.recoveryCodes }),
			{ status: 201, headers: response.headers },
		);
	}
	if (
		pathname === "/api/sessions/totp/enrollment" &&
		request.method === "POST"
	) {
		const input = await body(request);
		if (
			input === null ||
			typeof input.challengeToken !== "string" ||
			typeof input.enrollmentCode !== "string"
		)
			return json({ error: "invalidRequest" }, 400);
		const challenge = await repository.findChallenge(
			await (async (value) =>
				Array.from(
					new Uint8Array(
						await crypto.subtle.digest(
							"SHA-256",
							new TextEncoder().encode(value),
						),
					),
					(byte) => byte.toString(16).padStart(2, "0"),
				).join(""))(input.challengeToken),
		);
		if (
			challenge === null ||
			challenge.step !== "totpEnrollment" ||
			Date.parse(now) - Date.parse(challenge.createdAt) > 300000
		)
			return json({ error: "loginChallengeExpired" }, 401);
		const user = await dependencies.userRepository.findUserById(
			challenge.userId,
		);
		if (user === null || user.accountStatus !== "active")
			return json({ error: "loginChallengeExpired" }, 401);
		const since = new Date(Date.parse(now) - 15 * 60 * 1000).toISOString();
		if (
			(await repository.countRecentAttempts(user.userId, since as never)) >= 5
		)
			return json({ error: "tooManyTotpAttempts" }, 429);
		const accepted = await repository.consumeEnrollmentCode({
			userId: user.userId,
			tenantId: user.tenantId,
			codeHash: await enrollmentCodeHash(input.enrollmentCode),
			consumedAt: now as never,
		});
		if (!accepted) {
			await repository.recordAttempt(user.userId, now as never);
			return json({ error: "invalidEnrollmentCode" }, 401);
		}
		if (
			!(await repository.acceptEnrollmentCode({
				challengeHash: challenge.challengeHash,
				acceptedAt: now as never,
			}))
		)
			return json({ error: "loginChallengeExpired" }, 401);
		if (challenge.encryptedSecret === null)
			return json({ error: "loginChallengeExpired" }, 401);
		const secret = await cipher.decrypt(challenge.encryptedSecret);
		return json({
			secret,
			otpauthUri: buildTotpAuthUri({
				issuer: "MVP Video Manual Generator",
				accountName: user.loginEmail,
				secretBase32: secret,
			}),
		});
	}
	const user = await dependencies.viewerResolver(request);
	if (user === null || user.accountStatus !== "active")
		return json({ error: "unauthenticated" }, 401);
	if (pathname === "/api/me/totp") {
		if (request.method === "GET")
			return json({
				enrolled: (await repository.findCredential(user.userId)) !== null,
				required: await repository.findTenantRequired(user.tenantId),
				remainingRecoveryCodes: await repository.countUnusedRecoveryCodes(
					user.userId,
				),
			});
		const input = await body(request);
		if (request.method === "PUT") {
			if (input === null || typeof input.code !== "string")
				return json({ error: "invalidRequest" }, 400);
			const codes = await totpAccountEnrollmentConfirm({
				userId: user.userId,
				code: input.code,
				repository,
				cipher,
				nowMilliseconds: Date.parse(now),
				now,
			});
			if (codes.kind === "blocked")
				return json({ error: "tooManyTotpAttempts" }, 429);
			if (codes.kind === "invalid")
				return json({ error: "invalidTotpCode" }, 400);
			return json({ recoveryCodes: codes.recoveryCodes });
		}
		if (request.method === "DELETE") {
			if (input === null || typeof input.code !== "string")
				return json({ error: "invalidRequest" }, 400);
			const result = await totpAccountEnrollmentDelete({
				user,
				code: input.code,
				repository,
				cipher,
				nowMilliseconds: Date.parse(now),
				now,
			});
			if (result === "notEnrolled" || result === "deleted")
				return new Response(null, { status: 204 });
			if (result === "required")
				return json({ error: "totpRequiredByTenant" }, 409);
			if (result === "blocked")
				return json({ error: "tooManyTotpAttempts" }, 429);
			return json({ error: "invalidTotpCode" }, 400);
		}
	}
	if (pathname === "/api/me/totp/enrollment" && request.method === "POST") {
		const result = await totpAccountEnrollmentCreate({
			user,
			repository,
			cipher,
			now,
		});
		return result.kind === "alreadyEnrolled"
			? json({ error: "totpAlreadyEnrolled" }, 409)
			: json({ secret: result.secret, otpauthUri: result.otpauthUri }, 201);
	}
	if (
		pathname === "/api/tenant/security" ||
		pathname === "/api/tenant/security/enrollment-codes"
	) {
		const roles = await dependencies.roleRepository.listRoles({
			tenantId: null,
		});
		if (
			!roles.some(
				(role) =>
					user.roleIds.includes(role.roleId ?? "") &&
					role.roleKind === "tenantAdministrator",
			)
		)
			return json({ error: "forbidden" }, 403);
		if (
			pathname === "/api/tenant/security/enrollment-codes" &&
			request.method === "POST"
		) {
			const input = await body(request);
			if (input === null || typeof input.userId !== "string")
				return json({ error: "invalidRequest" }, 400);
			const target = await dependencies.userRepository.findUserById(
				input.userId,
			);
			if (
				target === null ||
				target.userId === user.userId ||
				target.tenantId !== user.tenantId ||
				target.accountStatus !== "active" ||
				(await repository.findCredential(target.userId)) !== null
			)
				return json({ error: "notFound" }, 404);
			const code = await issueEnrollmentCode({
				repository,
				userId: target.userId,
				tenantId: user.tenantId,
				now: now as never,
			});
			return json({ enrollmentCode: code }, 201);
		}
		if (pathname === "/api/tenant/security/enrollment-codes")
			return json({ error: "notFound" }, 404);
		if (request.method === "GET")
			return json({
				totpRequired: await repository.findTenantRequired(user.tenantId),
				unenrolledUsers: await repository.listUnenrolledUsers(
					user.tenantId,
					user.userId,
				),
			});
		if (request.method === "POST") {
			const input = await body(request);
			if (input === null || typeof input.userId !== "string")
				return json({ error: "invalidRequest" }, 400);
			const target = await dependencies.userRepository.findUserById(
				input.userId,
			);
			if (
				target === null ||
				target.tenantId !== user.tenantId ||
				target.accountStatus !== "active" ||
				(await repository.findCredential(target.userId)) !== null
			)
				return json({ error: "notFound" }, 404);
			const code = await issueEnrollmentCode({
				repository,
				userId: target.userId,
				tenantId: user.tenantId,
				now: now as never,
			});
			return json({ enrollmentCode: code }, 201);
		}
		const input = await body(request);
		if (input === null || typeof input.totpRequired !== "boolean")
			return json({ error: "invalidRequest" }, 400);
		const result = await totpTenantSecurityUpdate({
			tenantId: user.tenantId,
			ownerUserId: user.userId,
			required: input.totpRequired,
			repository,
		});
		return result === "ownerNotEnrolled"
			? json({ error: "ownerTotpNotEnrolled" }, 409)
			: json({ totpRequired: input.totpRequired });
	}
	return null;
};
