import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { SQLInputValue } from "node:sqlite";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildInitialAccountStatements } from "../application/initialAccount";
import { hashPassword } from "../domain/account/hashPassword";
import {
	createTenantAdministratorRole,
	createTenantDefinedRole,
} from "../domain/role/Role";
import type { UtcIso8601 } from "../domain/shared/UtcIso8601";
import type {
	OrganizationId,
	PositionId,
	RoleId,
	TenantId,
	UserId,
} from "../domain/shared/ids";
import { generateTotpCode } from "../domain/totp/totp";
import worker from "./index";

const password = "integration-password";
const secretKey = Buffer.alloc(32, 7).toString("base64");

type SqliteD1Statement = {
	bind: (...values: SQLInputValue[]) => SqliteD1Statement;
	run: () => Promise<{
		success: true;
		meta: { changes: number };
		results: [];
	}>;
	all: <T>() => Promise<{ results: T[] }>;
	first: <T>() => Promise<T | null>;
};

const createSqliteD1 = (database: DatabaseSync) => ({
	prepare: (sql: string) => {
		let values: SQLInputValue[] = [];
		const statement = {
			bind: (...bound: SQLInputValue[]) => {
				values = bound;
				return statement;
			},
			run: async () => {
				const result = database.prepare(sql).run(...values);
				return {
					success: true,
					meta: { changes: Number(result.changes) },
					results: [],
				};
			},
			all: async <T>() => ({
				results: database.prepare(sql).all(...values) as T[],
			}),
			first: async <T>() =>
				(database.prepare(sql).get(...values) as T | undefined) ?? null,
		};
		return statement;
	},
	batch: async (statements: SqliteD1Statement[]) => {
		database.exec("BEGIN");
		try {
			const results = [];
			for (const statement of statements) results.push(await statement.run());
			database.exec("COMMIT");
			return results;
		} catch (error) {
			database.exec("ROLLBACK");
			throw error;
		}
	},
});

const createDatabase = async () => {
	const database = new DatabaseSync(":memory:");
	database.exec(
		readdirSync("migrations")
			.filter((file) => /^\d{4}_.+\.sql$/.test(file))
			.sort()
			.map((file) => readFileSync(`migrations/${file}`, "utf8"))
			.join("\n"),
	);
	const tenantId = "tenant-totp" as TenantId;
	const role = createTenantAdministratorRole(tenantId);
	const statements = buildInitialAccountStatements({
		tenantId,
		tenantName: "TOTP Tenant",
		organizationId: "organization-totp" as OrganizationId,
		organizationName: "TOTP Organization",
		positionId: "position-totp" as PositionId,
		positionRank: 1,
		positionName: "TOTP Position",
		roleId: "role-totp-owner" as RoleId,
		roleKind: role.roleKind,
		roleName: role.roleName,
		permissionCodes: [...role.permissionCodes],
		userId: "user-totp-owner" as UserId,
		displayName: "TOTP Owner",
		loginEmail: "totp-owner@example.invalid",
		passwordHash: await hashPassword(password),
		createdAt: "2026-12-27T00:00:00.000Z" as UtcIso8601,
	});
	for (const statement of statements)
		database
			.prepare(statement.query)
			.run(...(statement.values as SQLInputValue[]));
	return { database, tenantId, email: "totp-owner@example.invalid" };
};

const request = (
	path: string,
	method = "GET",
	body?: unknown,
	cookie?: string,
) =>
	new Request(`https://example.test${path}`, {
		method,
		headers: {
			...(body ? { "Content-Type": "application/json" } : {}),
			...(cookie ? { Cookie: cookie } : {}),
		},
		body: body ? JSON.stringify(body) : undefined,
	});

const createEnvironment = async (
	featureFlags: string,
	totpEncryptionKey = secretKey,
) => {
	const fixture = await createDatabase();
	return {
		fixture,
		environment: {
			DB: createSqliteD1(fixture.database),
			FEATURE_FLAGS: featureFlags,
			TOTP_ENCRYPTION_KEY: totpEncryptionKey,
		},
	};
};

const json = async (response: Response) => response.json();
const cookie = (response: Response) => response.headers.get("set-cookie") ?? "";

const seedUser = async (
	fixture: Awaited<ReturnType<typeof createDatabase>>,
	input: { userId: string; email: string; roleId?: string; status?: string },
) => {
	const roleId = input.roleId ?? "role-totp-member";
	const role = createTenantDefinedRole({
		tenantId: fixture.tenantId,
		roleName: "Member",
		permissionCodes: [],
	});
	if (role.status === "error") throw new Error("role setup failed");
	fixture.database
		.prepare(
			"INSERT OR IGNORE INTO roles (role_id, tenant_id, role_kind, role_name, permission_codes) VALUES (?, ?, ?, ?, ?)",
		)
		.run(
			roleId,
			fixture.tenantId,
			role.role.roleKind,
			role.role.roleName,
			"[]",
		);
	fixture.database
		.prepare(
			"INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES (?, ?, ?, ?, ?, ?)",
		)
		.run(
			input.userId,
			fixture.tenantId,
			input.email,
			input.email,
			await hashPassword(password),
			input.status ?? "active",
		);
	fixture.database
		.prepare("INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)")
		.run(input.userId, roleId);
};

const seedTenantAdministrator = async (
	fixture: Awaited<ReturnType<typeof createDatabase>>,
	input: { userId: string; email: string },
) => {
	const role = createTenantAdministratorRole(fixture.tenantId);
	fixture.database
		.prepare(
			"INSERT OR IGNORE INTO roles (role_id, tenant_id, role_kind, role_name, permission_codes) VALUES (?, ?, ?, ?, ?)",
		)
		.run(
			"role-totp-second-owner",
			fixture.tenantId,
			role.roleKind,
			role.roleName,
			JSON.stringify([...role.permissionCodes]),
		);
	fixture.database
		.prepare(
			"INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES (?, ?, ?, ?, ?, ?)",
		)
		.run(
			input.userId,
			fixture.tenantId,
			input.email,
			input.email,
			await hashPassword(password),
			"active",
		);
	fixture.database
		.prepare("INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)")
		.run(input.userId, "role-totp-second-owner");
};

const login = async (environment: unknown, email: string) =>
	worker.fetch(
		request("/api/sessions", "POST", { loginEmail: email, password }),
		environment as never,
	);

afterEach(() => vi.useRealTimers());

describe("worker TOTP HTTP contract", () => {
	it.each([
		["/api/sessions/totp", "POST"],
		["/api/me/totp", "GET"],
		["/api/me/totp/enrollment", "POST"],
		["/api/tenant/security", "GET"],
		["/api/tenant/security", "PUT"],
	])(
		"returns 404 for %s when the feature flag is off",
		async ([path, method]) => {
			const { environment } = await createEnvironment("recording");
			const response = await worker.fetch(
				request(path, method),
				environment as never,
			);

			expect(response.status).toBe(404);
		},
	);

	it("keeps the existing session login contract when the flag is off", async () => {
		const { environment, fixture } = await createEnvironment("recording");
		const response = await worker.fetch(
			request("/api/sessions", "POST", {
				loginEmail: "totp-owner@example.invalid",
				password,
			}),
			environment as never,
		);

		expect(response.status).toBe(201);
		expect(cookie(response)).toContain("session=");
		expect(await json(response)).toMatchObject({
			user: { displayName: "TOTP Owner" },
		});
		fixture.database.close();
	});

	it("keeps an enrolled user's login unchanged when the flag is off", async () => {
		const { environment, fixture } = await createEnvironment(
			"two-factor-authentication",
		);
		const email = fixture.email;
		const initial = await login(environment, email);
		const enrollment = await worker.fetch(
			request("/api/me/totp/enrollment", "POST", undefined, cookie(initial)),
			environment as never,
		);
		const { secret } = (await json(enrollment)) as { secret: string };
		await worker.fetch(
			request(
				"/api/me/totp",
				"PUT",
				{ code: await generateTotpCode(secret, Date.now()) },
				cookie(initial),
			),
			environment as never,
		);
		environment.FEATURE_FLAGS = "recording";
		const response = await login(environment, email);
		expect(response.status).toBe(201);
		expect(cookie(response)).toContain("session=");
	});

	it("does not issue a session when an enrolled login has no encryption key", async () => {
		const { environment, fixture } = await createEnvironment(
			"two-factor-authentication",
		);
		const initial = await login(environment, fixture.email);
		const enrollment = await worker.fetch(
			request("/api/me/totp/enrollment", "POST", undefined, cookie(initial)),
			environment as never,
		);
		const { secret } = (await json(enrollment)) as { secret: string };
		const confirmation = await worker.fetch(
			request(
				"/api/me/totp",
				"PUT",
				{ code: await generateTotpCode(secret, Date.now()) },
				cookie(initial),
			),
			environment as never,
		);
		expect(confirmation.status).toBe(200);

		(environment as { TOTP_ENCRYPTION_KEY?: string }).TOTP_ENCRYPTION_KEY =
			undefined;
		const response = await login(environment, fixture.email);
		expect(response.status).toBe(500);
		expect(cookie(response)).toBe("");
	});

	it("requires authentication for every enabled TOTP endpoint", async () => {
		const { environment } = await createEnvironment(
			"two-factor-authentication",
		);
		for (const [path, method] of [
			["/api/me/totp", "GET"],
			["/api/me/totp/enrollment", "POST"],
			["/api/tenant/security", "GET"],
			["/api/tenant/security", "PUT"],
		]) {
			const response = await worker.fetch(
				request(
					path,
					method,
					method === "PUT" ? { totpRequired: true } : undefined,
				),
				environment as never,
			);
			expect(response.status).toBe(401);
		}
	});

	it("enrols, confirms, reports, disables, and re-enrols TOTP", async () => {
		const { environment, fixture } = await createEnvironment(
			"two-factor-authentication",
		);
		const email = fixture.email;
		const login = await worker.fetch(
			request("/api/sessions", "POST", { loginEmail: email, password }),
			environment as never,
		);
		const sessionCookie = cookie(login);
		const enrollment = await worker.fetch(
			request("/api/me/totp/enrollment", "POST", undefined, sessionCookie),
			environment as never,
		);
		expect(enrollment.status).toBe(201);
		const enrollmentBody = (await json(enrollment)) as {
			secret: string;
			otpauthUri: string;
		};
		expect(enrollmentBody.otpauthUri).toContain(enrollmentBody.secret);

		const confirmation = await worker.fetch(
			request(
				"/api/me/totp",
				"PUT",
				{ code: await generateTotpCode(enrollmentBody.secret, Date.now()) },
				sessionCookie,
			),
			environment as never,
		);
		expect(confirmation.status).toBe(200);
		expect((await json(confirmation)).recoveryCodes).toHaveLength(10);
		await expect(
			worker.fetch(
				request("/api/me/totp", "GET", undefined, sessionCookie),
				environment as never,
			),
		).resolves.toMatchObject({ status: 200 });

		const duplicate = await worker.fetch(
			request("/api/me/totp/enrollment", "POST", undefined, sessionCookie),
			environment as never,
		);
		expect(duplicate.status).toBe(409);

		const disable = await worker.fetch(
			request(
				"/api/me/totp",
				"DELETE",
				{
					code: await generateTotpCode(
						enrollmentBody.secret,
						Date.now() + 30_000,
					),
				},
				sessionCookie,
			),
			environment as never,
		);
		expect(disable.status).toBe(204);
	});

	it("requires the second login step and accepts a TOTP only once", async () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date("2026-12-27T00:00:00.000Z"));
		const { environment, fixture } = await createEnvironment(
			"two-factor-authentication",
		);
		const email = fixture.email;
		const initial = await login(environment, email);
		const enrollment = await worker.fetch(
			request("/api/me/totp/enrollment", "POST", undefined, cookie(initial)),
			environment as never,
		);
		const { secret } = (await json(enrollment)) as { secret: string };
		const confirmationCode = await generateTotpCode(secret, Date.now());
		expect(
			(
				await worker.fetch(
					request(
						"/api/me/totp",
						"PUT",
						{ code: confirmationCode },
						cookie(initial),
					),
					environment as never,
				)
			).status,
		).toBe(200);
		const secondLogin = await login(environment, email);
		expect(secondLogin.status).toBe(200);
		const secondLoginBody = await json(secondLogin);
		expect(secondLoginBody).toMatchObject({ step: "totpCode" });
		expect(cookie(secondLogin)).toBe("");
		const challengeToken = (secondLoginBody as { challengeToken: string })
			.challengeToken;
		const confirmationCodeReplay = await worker.fetch(
			request("/api/sessions/totp", "POST", {
				challengeToken,
				code: confirmationCode,
			}),
			environment as never,
		);
		expect(confirmationCodeReplay.status).toBe(401);
		expect(await json(confirmationCodeReplay)).toEqual({
			error: "invalidTotpCode",
		});
		const code = await generateTotpCode(secret, Date.now() + 30_000);
		const accepted = await worker.fetch(
			request(
				"/api/sessions/totp",
				"POST",
				{ challengeToken, code },
				undefined,
			),
			environment as never,
		);
		expect(accepted.status).toBe(201);
		expect(cookie(accepted)).toContain("session=");
		const reused = await worker.fetch(
			request(
				"/api/sessions/totp",
				"POST",
				{ challengeToken, code },
				undefined,
			),
			environment as never,
		);
		expect(reused.status).toBe(401);
		expect(await json(reused)).toEqual({ error: "loginChallengeExpired" });
		const secondChallenge = await login(environment, email);
		const secondChallengeBody = (await json(secondChallenge)) as {
			challengeToken: string;
		};
		const reusedTimeStep = await worker.fetch(
			request("/api/sessions/totp", "POST", {
				challengeToken: secondChallengeBody.challengeToken,
				code,
			}),
			environment as never,
		);
		expect(reusedTimeStep.status).toBe(401);
		expect(await json(reusedTimeStep)).toEqual({ error: "invalidTotpCode" });
		fixture.database.close();
	});

	it("rejects wrong, unknown, and expired challenges", async () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date("2026-12-27T00:00:00.000Z"));
		const { environment, fixture } = await createEnvironment(
			"two-factor-authentication",
		);
		const email = fixture.email;
		const initial = await login(environment, email);
		const enrollment = await worker.fetch(
			request("/api/me/totp/enrollment", "POST", undefined, cookie(initial)),
			environment as never,
		);
		const { secret } = (await json(enrollment)) as { secret: string };
		await worker.fetch(
			request(
				"/api/me/totp",
				"PUT",
				{ code: await generateTotpCode(secret, Date.now()) },
				cookie(initial),
			),
			environment as never,
		);
		const challenge = await login(environment, email);
		const token = ((await json(challenge)) as { challengeToken: string })
			.challengeToken;
		const wrong = await worker.fetch(
			request("/api/sessions/totp", "POST", {
				challengeToken: token,
				code: "000000",
			}),
			environment as never,
		);
		expect(wrong.status).toBe(401);
		expect(await json(wrong)).toEqual({ error: "invalidTotpCode" });
		const unknown = await worker.fetch(
			request("/api/sessions/totp", "POST", {
				challengeToken: "unknown",
				code: "000000",
			}),
			environment as never,
		);
		expect(unknown.status).toBe(401);
		expect(await json(unknown)).toEqual({ error: "loginChallengeExpired" });
		vi.advanceTimersByTime(5 * 60_000 + 1);
		const expired = await worker.fetch(
			request("/api/sessions/totp", "POST", {
				challengeToken: token,
				code: "000000",
			}),
			environment as never,
		);
		expect(expired.status).toBe(401);
		expect(await json(expired)).toEqual({ error: "loginChallengeExpired" });
		fixture.database.close();
	});

	it("uses a recovery code once and reports the remaining count", async () => {
		const { environment, fixture } = await createEnvironment(
			"two-factor-authentication",
		);
		const email = fixture.email;
		const initial = await login(environment, email);
		const enrollment = await worker.fetch(
			request("/api/me/totp/enrollment", "POST", undefined, cookie(initial)),
			environment as never,
		);
		const { secret } = (await json(enrollment)) as { secret: string };
		const confirmed = await worker.fetch(
			request(
				"/api/me/totp",
				"PUT",
				{ code: await generateTotpCode(secret, Date.now()) },
				cookie(initial),
			),
			environment as never,
		);
		const recoveryCode = (
			(await json(confirmed)) as { recoveryCodes: string[] }
		).recoveryCodes[0];
		const challenge = await login(environment, email);
		const token = ((await json(challenge)) as { challengeToken: string })
			.challengeToken;
		const accepted = await worker.fetch(
			request("/api/sessions/totp", "POST", {
				challengeToken: token,
				code: recoveryCode,
			}),
			environment as never,
		);
		expect(accepted.status).toBe(201);
		const report = await worker.fetch(
			request("/api/me/totp", "GET", undefined, cookie(accepted)),
			environment as never,
		);
		expect(await json(report)).toMatchObject({ remainingRecoveryCodes: 9 });
	});

	it("limits five wrong codes on enrollment confirmation to 429 within the window", async () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date("2026-12-27T00:00:00.000Z"));
		const { environment, fixture } = await createEnvironment(
			"two-factor-authentication",
		);
		const initial = await login(environment, fixture.email);
		const enrollment = await worker.fetch(
			request("/api/me/totp/enrollment", "POST", undefined, cookie(initial)),
			environment as never,
		);
		expect(enrollment.status).toBe(201);
		for (let attempt = 0; attempt < 5; attempt += 1) {
			const failure = await worker.fetch(
				request("/api/me/totp", "PUT", { code: "000000" }, cookie(initial)),
				environment as never,
			);
			expect(failure.status).toBe(400);
			expect(await json(failure)).toEqual({ error: "invalidTotpCode" });
		}
		const blocked = await worker.fetch(
			request("/api/me/totp", "PUT", { code: "000000" }, cookie(initial)),
			environment as never,
		);
		expect(blocked.status).toBe(429);
		expect(await json(blocked)).toEqual({ error: "tooManyTotpAttempts" });
	});

	it("limits five failed codes across challenges and clears the window", async () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date("2026-12-27T00:00:00.000Z"));
		const { environment, fixture } = await createEnvironment(
			"two-factor-authentication",
		);
		const email = fixture.email;
		const initial = await login(environment, email);
		const enrollment = await worker.fetch(
			request("/api/me/totp/enrollment", "POST", undefined, cookie(initial)),
			environment as never,
		);
		const { secret } = (await json(enrollment)) as { secret: string };
		await worker.fetch(
			request(
				"/api/me/totp",
				"PUT",
				{ code: await generateTotpCode(secret, Date.now()) },
				cookie(initial),
			),
			environment as never,
		);
		for (let attempt = 0; attempt < 5; attempt += 1) {
			const challenge = await login(environment, email);
			const token = ((await json(challenge)) as { challengeToken: string })
				.challengeToken;
			const failure = await worker.fetch(
				request("/api/sessions/totp", "POST", {
					challengeToken: token,
					code: "000000",
				}),
				environment as never,
			);
			expect(failure.status).toBe(401);
		}
		const blockedChallenge = await login(environment, email);
		const blockedToken = (
			(await json(blockedChallenge)) as { challengeToken: string }
		).challengeToken;
		const blocked = await worker.fetch(
			request("/api/sessions/totp", "POST", {
				challengeToken: blockedToken,
				code: "000000",
			}),
			environment as never,
		);
		expect(blocked.status).toBe(429);
		expect(await json(blocked)).toEqual({ error: "tooManyTotpAttempts" });
		vi.advanceTimersByTime(15 * 60_000 + 1);
		const clearChallenge = await login(environment, email);
		const clearToken = (
			(await json(clearChallenge)) as { challengeToken: string }
		).challengeToken;
		expect(
			(
				await worker.fetch(
					request("/api/sessions/totp", "POST", {
						challengeToken: clearToken,
						code: "000000",
					}),
					environment as never,
				)
			).status,
		).toBe(401);
		fixture.database.close();
	});

	it("enforces tenant security and requires an owner-issued enrolment code", async () => {
		const { environment, fixture } = await createEnvironment(
			"two-factor-authentication",
		);
		const email = fixture.email;
		await seedUser(fixture, {
			userId: "user-totp-member",
			email: "member@example.invalid",
		});
		const memberLogin = await login(environment, "member@example.invalid");
		const memberCookie = cookie(memberLogin);
		const forbidden = await worker.fetch(
			request(
				"/api/tenant/security",
				"PUT",
				{ totpRequired: true },
				memberCookie,
			),
			environment as never,
		);
		expect(forbidden.status).toBe(403);
		const ownerCookie = cookie(await login(environment, email));
		const notEnrolled = await worker.fetch(
			request(
				"/api/tenant/security",
				"PUT",
				{ totpRequired: true },
				ownerCookie,
			),
			environment as never,
		);
		expect(notEnrolled.status).toBe(409);
		expect(await json(notEnrolled)).toEqual({ error: "ownerTotpNotEnrolled" });
		const enrollment = await worker.fetch(
			request("/api/me/totp/enrollment", "POST", undefined, ownerCookie),
			environment as never,
		);
		const { secret } = (await json(enrollment)) as { secret: string };
		await worker.fetch(
			request(
				"/api/me/totp",
				"PUT",
				{ code: await generateTotpCode(secret, Date.now()) },
				ownerCookie,
			),
			environment as never,
		);
		const oldMemberSession = await login(environment, "member@example.invalid");
		const enabled = await worker.fetch(
			request(
				"/api/tenant/security",
				"PUT",
				{ totpRequired: true },
				ownerCookie,
			),
			environment as never,
		);
		expect(await json(enabled)).toEqual({ totpRequired: true });
		const revoked = await worker.fetch(
			request("/api/me/totp", "GET", undefined, cookie(oldMemberSession)),
			environment as never,
		);
		expect(revoked.status).toBe(401);
		const forced = await login(environment, "member@example.invalid");
		const forcedBody = (await json(forced)) as {
			step: string;
			challengeToken: string;
		};
		expect(forcedBody).toMatchObject({ step: "totpEnrollment" });
		expect(forcedBody).not.toHaveProperty("secret");
		expect(forcedBody).not.toHaveProperty("otpauthUri");
		expect(cookie(forced)).toBe("");

		const missingCode = await worker.fetch(
			request("/api/sessions/totp", "POST", {
				challengeToken: forcedBody.challengeToken,
				code: "000000",
			}),
			environment as never,
		);
		expect(missingCode.status).toBe(401);
		expect(await json(missingCode)).toEqual({ error: "invalidEnrollmentCode" });

		const issued = await worker.fetch(
			request(
				"/api/tenant/security/enrollment-codes",
				"POST",
				{ userId: "user-totp-member" },
				ownerCookie,
			),
			environment as never,
		);
		expect(issued.status).toBe(201);
		const enrollmentCode = ((await json(issued)) as { enrollmentCode: string })
			.enrollmentCode;
		expect(enrollmentCode).toMatch(/^[a-z0-9-]+$/);
		const issuedAgain = await worker.fetch(
			request(
				"/api/tenant/security/enrollment-codes",
				"POST",
				{ userId: "user-totp-member" },
				ownerCookie,
			),
			environment as never,
		);
		expect(issuedAgain.status).toBe(201);
		const replacementCode = (
			(await json(issuedAgain)) as { enrollmentCode: string }
		).enrollmentCode;
		expect(replacementCode).not.toBe(enrollmentCode);
		const replacedOldCode = await worker.fetch(
			request("/api/sessions/totp/enrollment", "POST", {
				challengeToken: forcedBody.challengeToken,
				enrollmentCode,
			}),
			environment as never,
		);
		expect(replacedOldCode.status).toBe(401);
		expect(await json(replacedOldCode)).toEqual({
			error: "invalidEnrollmentCode",
		});
		const enrollmentCodeToUse = replacementCode;

		const forcedEnrollment = await worker.fetch(
			request("/api/sessions/totp/enrollment", "POST", {
				challengeToken: forcedBody.challengeToken,
				enrollmentCode: enrollmentCodeToUse,
			}),
			environment as never,
		);
		expect(forcedEnrollment.status).toBe(200);
		const enrollmentBody = (await json(forcedEnrollment)) as {
			secret: string;
			otpauthUri: string;
		};
		expect(enrollmentBody.otpauthUri).toContain(enrollmentBody.secret);
		const completed = await worker.fetch(
			request("/api/sessions/totp", "POST", {
				challengeToken: forcedBody.challengeToken,
				code: await generateTotpCode(enrollmentBody.secret, Date.now()),
			}),
			environment as never,
		);
		expect(completed.status).toBe(201);
		expect(cookie(completed)).toContain("session=");
		expect((await json(completed.clone())).recoveryCodes).toHaveLength(10);
		const reusedCode = await worker.fetch(
			request("/api/sessions/totp/enrollment", "POST", {
				challengeToken: forcedBody.challengeToken,
				enrollmentCode,
			}),
			environment as never,
		);
		expect(reusedCode.status).toBe(401);
		expect(await json(reusedCode)).toEqual({ error: "loginChallengeExpired" });
		const disabledTenant = await worker.fetch(
			request(
				"/api/tenant/security",
				"PUT",
				{ totpRequired: false },
				ownerCookie,
			),
			environment as never,
		);
		expect(await json(disabledTenant)).toEqual({ totpRequired: false });
		const requiredDisable = await worker.fetch(
			request("/api/me/totp", "DELETE", { code: "000000" }, ownerCookie),
			environment as never,
		);
		expect(requiredDisable.status).toBe(400);
		const reenabledTenant = await worker.fetch(
			request(
				"/api/tenant/security",
				"PUT",
				{ totpRequired: true },
				ownerCookie,
			),
			environment as never,
		);
		expect(reenabledTenant.status).toBe(200);
		const requiredDelete = await worker.fetch(
			request(
				"/api/me/totp",
				"DELETE",
				{ code: await generateTotpCode(secret, Date.now() + 30_000) },
				ownerCookie,
			),
			environment as never,
		);
		expect(requiredDelete.status).toBe(409);
	});

	it("lists active unenrolled users and restricts enrollment-code issuance", async () => {
		const { environment, fixture } = await createEnvironment(
			"two-factor-authentication",
		);
		await seedUser(fixture, {
			userId: "user-totp-member",
			email: "member@example.invalid",
		});
		await seedUser(fixture, {
			userId: "user-totp-stopped",
			email: "stopped@example.invalid",
			status: "stopped",
		});
		await seedTenantAdministrator(fixture, {
			userId: "user-totp-second-owner",
			email: "second-owner@example.invalid",
		});
		const ownerCookie = cookie(await login(environment, fixture.email));
		const listed = await worker.fetch(
			request("/api/tenant/security", "GET", undefined, ownerCookie),
			environment as never,
		);
		expect(listed.status).toBe(200);
		expect(await json(listed)).toMatchObject({
			totpRequired: false,
			unenrolledUsers: [
				{
					userId: "user-totp-member",
					displayName: "member@example.invalid",
					loginEmail: "member@example.invalid",
				},
				{
					userId: "user-totp-second-owner",
					displayName: "second-owner@example.invalid",
					loginEmail: "second-owner@example.invalid",
				},
			],
		});
		const memberCookie = cookie(
			await login(environment, "member@example.invalid"),
		);
		const forbidden = await worker.fetch(
			request(
				"/api/tenant/security/enrollment-codes",
				"POST",
				{ userId: "user-totp-member" },
				memberCookie,
			),
			environment as never,
		);
		expect(forbidden.status).toBe(403);
		const ownerIssued = await worker.fetch(
			request(
				"/api/tenant/security/enrollment-codes",
				"POST",
				{ userId: "user-totp-second-owner" },
				ownerCookie,
			),
			environment as never,
		);
		expect(ownerIssued.status).toBe(201);
		expect(await json(ownerIssued)).toMatchObject({
			enrollmentCode: expect.stringMatching(/^[a-z0-9-]+$/),
		});
		for (const userId of ["missing-user", "user-totp-stopped"]) {
			const missing = await worker.fetch(
				request(
					"/api/tenant/security/enrollment-codes",
					"POST",
					{ userId },
					ownerCookie,
				),
				environment as never,
			);
			expect(missing.status).toBe(404);
		}
	});

	it("rejects an incorrect disable code and is idempotent for an unenrolled user", async () => {
		const { environment, fixture } = await createEnvironment(
			"two-factor-authentication",
		);
		const email = fixture.email;
		const ownerCookie = cookie(await login(environment, email));
		const beforeEnrollment = await worker.fetch(
			request("/api/me/totp", "DELETE", { code: "000000" }, ownerCookie),
			environment as never,
		);
		expect(beforeEnrollment.status).toBe(204);
		const enrollment = await worker.fetch(
			request("/api/me/totp/enrollment", "POST", undefined, ownerCookie),
			environment as never,
		);
		const { secret } = (await json(enrollment)) as { secret: string };
		await worker.fetch(
			request(
				"/api/me/totp",
				"PUT",
				{ code: await generateTotpCode(secret, Date.now()) },
				ownerCookie,
			),
			environment as never,
		);
		const wrong = await worker.fetch(
			request("/api/me/totp", "DELETE", { code: "000000" }, ownerCookie),
			environment as never,
		);
		expect(wrong.status).toBe(400);
		expect(await json(wrong)).toEqual({ error: "invalidTotpCode" });
	});

	it("blocks stopped accounts at both login steps and does not store plaintext secrets", async () => {
		const { environment, fixture } = await createEnvironment(
			"two-factor-authentication",
		);
		const email = fixture.email;
		const ownerCookie = cookie(await login(environment, email));
		const enrollment = await worker.fetch(
			request("/api/me/totp/enrollment", "POST", undefined, ownerCookie),
			environment as never,
		);
		const { secret } = (await json(enrollment)) as { secret: string };
		const confirmed = await worker.fetch(
			request(
				"/api/me/totp",
				"PUT",
				{ code: await generateTotpCode(secret, Date.now()) },
				ownerCookie,
			),
			environment as never,
		);
		const recoveryCodes = (
			(await json(confirmed)) as { recoveryCodes: string[] }
		).recoveryCodes;
		const rows = fixture.database
			.prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
			.all() as { name: string }[];
		const values = rows.flatMap(({ name }) => {
			try {
				return fixture.database
					.prepare(`SELECT * FROM ${name}`)
					.all() as Record<string, unknown>[];
			} catch {
				return [];
			}
		});
		expect(values.flatMap((row) => Object.values(row))).not.toContain(secret);
		for (const code of recoveryCodes)
			expect(values.flatMap((row) => Object.values(row))).not.toContain(code);
		const pendingLogin = await login(environment, email);
		const pendingBody = (await json(pendingLogin)) as {
			challengeToken: string;
		};
		fixture.database
			.prepare("UPDATE users SET account_status = 'stopped' WHERE user_id = ?")
			.run("user-totp-owner");
		const stoppedLogin = await login(environment, email);
		expect(stoppedLogin.status).toBe(401);
		const stoppedSecondStep = await worker.fetch(
			request("/api/sessions/totp", "POST", {
				challengeToken: pendingBody.challengeToken,
				code: await generateTotpCode(secret, Date.now() + 30_000),
			}),
			environment as never,
		);
		expect(stoppedSecondStep.status).toBe(401);
	});
});
