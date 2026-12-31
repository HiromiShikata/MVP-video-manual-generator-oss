import { verifyPassword } from "../domain/account/hashPassword";
import { hashPassword } from "../domain/account/passwordHashing";
import type { Role } from "../domain/role/Role";
import { createTenantDefinedRole } from "../domain/role/Role";
import {
	canCreateRoleWithPermissions,
	canGrantRole,
	roleGrantCallerFrom,
} from "../domain/role/RoleGrant";
import type {
	PositionId,
	RoleId,
	TenantId,
	UserId,
} from "../domain/shared/ids";
import { validateTenantUniqueName } from "../domain/shared/TenantUniqueName";
import type { UtcIso8601 } from "../domain/shared/UtcIso8601";
import { canChangeUserAccountStatus } from "../domain/user/canChangeUserAccountStatus";
import type { AccountStatus, User } from "../domain/user/User";
import { USER_EDIT_FEATURE_FLAG } from "../featureFlags";
import type { ApplicationDependencies } from "./ApplicationDependencies";
import type { BulkValidationOutcome } from "./bulkImport/bulkImportTypes";
import { validateOrganizationCsv } from "./bulkImport/organizationCsv";
import { validatePositionCsv } from "./bulkImport/positionCsv";
import { userCsvColumns, validateUserCsv } from "./bulkImport/userCsv";
import { validateRows } from "./bulkImport/validation";
import { tokenFrom, tokenHash } from "./sessionToken";

const json = (body: unknown, status = 200): Response =>
	Response.json(body, { status });
const randomHex = (length: number): string =>
	Array.from(crypto.getRandomValues(new Uint8Array(length)), (byte) =>
		byte.toString(16).padStart(2, "0"),
	).join("");
const rolesFor = (user: User, roles: Role[]): Role[] =>
	roles.filter(
		(role) => role.roleId !== undefined && user.roleIds.includes(role.roleId),
	);
const isSuper = (roles: Role[]): boolean =>
	roles.some((role) => role.roleKind === "superUser");
const canManage = (roles: Role[]): boolean =>
	roles.some(
		(role) =>
			role.roleKind === "tenantAdministrator" ||
			role.permissionCodes.includes("registerUser"),
	);
const parse = async (
	request: Request,
): Promise<Record<string, unknown> | null> => {
	try {
		const value: unknown = await request.json();
		return typeof value === "object" && value !== null
			? (value as Record<string, unknown>)
			: null;
	} catch {
		return null;
	}
};
const publicUser = (user: User): Record<string, unknown> => ({
	userId: user.userId,
	displayName: user.displayName,
	tenantId: user.tenantId,
});
const editableUserFields = (user: User): Record<string, unknown> => ({
	roleIds: user.roleIds,
	userOrganizationPositions: user.userOrganizationPositions,
	userOrganizations: user.userOrganizations,
});
const roleKindRank: Record<Role["roleKind"], number> = {
	tenantDefined: 0,
	tenantAdministrator: 1,
	superUser: 2,
};
const currentUserShape = async (
	user: User,
	dependencies: ApplicationDependencies,
): Promise<Record<string, unknown>> => {
	const [roles, tenant, organizations, positions] = await Promise.all([
		dependencies.roleRepository.listRoles({ tenantId: null }),
		dependencies.tenantRepository.findTenantById(user.tenantId),
		dependencies.organizationRepository.listOrganizations({
			tenantId: user.tenantId,
		}),
		dependencies.positionRepository.listPositions({ tenantId: user.tenantId }),
	]);
	const userRoles = roles.filter(
		(role) => role.roleId !== undefined && user.roleIds.includes(role.roleId),
	);
	const highestRole = userRoles.reduce<Role["roleKind"]>(
		(highest, role) =>
			roleKindRank[role.roleKind] > roleKindRank[highest]
				? role.roleKind
				: highest,
		"tenantDefined",
	);
	return {
		userId: user.userId,
		displayName: user.displayName,
		tenantId: user.tenantId,
		tenantName: tenant?.tenantName ?? "",
		organizationNames: user.userOrganizationPositions
			.map(
				(assignment) =>
					organizations.find(
						(organization) =>
							organization.organizationId === assignment.organizationId,
					)?.organizationName,
			)
			.filter((name): name is string => name !== undefined),
		positionNames: user.userOrganizationPositions
			.map(
				(assignment) =>
					positions.find(
						(position) => position.positionId === assignment.positionId,
					)?.positionName,
			)
			.filter((name): name is string => name !== undefined),
		roleKind: highestRole,
		permissionCodes: [
			...new Set(userRoles.flatMap((role) => role.permissionCodes)),
		],
	};
};
const usageDayJst = (now: UtcIso8601): string =>
	new Date(Date.parse(now) + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);

export const handleRequest = async (
	request: Request,
	dependencies: ApplicationDependencies,
	featureFlags: ReadonlySet<string> = dependencies.featureFlags ?? new Set(),
): Promise<Response> => {
	const url = new URL(request.url);
	if (request.method === "GET" && url.pathname === "/api/health")
		return json({ status: "ok" });
	if (request.method === "POST" && url.pathname === "/api/sessions") {
		const body = await parse(request);
		if (
			body === null ||
			typeof body.loginEmail !== "string" ||
			typeof body.password !== "string"
		)
			return json({ error: "invalidRequest" }, 400);
		const loginAttemptRateLimiters = dependencies.loginAttemptRateLimiters;
		if (loginAttemptRateLimiters !== undefined) {
			const clientAddress =
				request.headers.get("cf-connecting-ip") ?? "unknown";
			const emailKey = body.loginEmail.trim().toLowerCase();
			let limits: [boolean, boolean];
			try {
				limits = await Promise.all([
					loginAttemptRateLimiters.byAddressAndEmail.isWithinLimit(
						`${clientAddress}|${emailKey}`,
					),
					loginAttemptRateLimiters.byAddress.isWithinLimit(clientAddress),
				]);
			} catch (error) {
				console.error("sign-in attempt rate limiter failed", error);
				return json({ error: "rateLimitUnavailable" }, 503);
			}
			const [withinPairLimit, withinAddressLimit] = limits;
			if (!withinPairLimit || !withinAddressLimit)
				return json({ error: "rateLimited" }, 429);
		}
		const credential =
			await dependencies.userRepository.findCredentialByLoginEmail(
				body.loginEmail,
			);
		if (
			credential === null ||
			credential.user.accountStatus !== "active" ||
			body.password.length === 0 ||
			!(await verifyPassword({
				password: body.password,
				passwordHash: credential.passwordHash,
			}))
		)
			return json({ error: "invalidCredentials" }, 401);
		const token = randomHex(32);
		const expiresAt = new Date(
			Date.parse(dependencies.now()) + 7 * 24 * 60 * 60 * 1000,
		).toISOString() as UtcIso8601;
		await dependencies.sessionRepository.saveSession({
			sessionTokenHash: await tokenHash(token),
			userId: credential.user.userId,
			expiresAt,
		});
		return new Response(
			JSON.stringify({
				user: await currentUserShape(credential.user, dependencies),
			}),
			{
				status: 201,
				headers: {
					"content-type": "application/json",
					"set-cookie": `session=${token}; HttpOnly; SameSite=Lax; Path=/; Secure; Max-Age=604800`,
				},
			},
		);
	}
	const managedPaths = [
		"/api/users",
		"/api/roles",
		"/api/organizations",
		"/api/positions",
	];
	const tenantPaths = [...managedPaths, "/api/tenants"];
	const importPaths = [
		"/api/users/import",
		"/api/organizations/import",
		"/api/positions/import",
	];
	const rawToken = tokenFrom(request);
	let currentUser: User | null = null;
	let currentRoles: Role[] = [];
	if (rawToken !== null) {
		const hashedToken = await tokenHash(rawToken);
		const userId =
			await dependencies.sessionRepository.findUserIdBySessionTokenHash({
				sessionTokenHash: hashedToken,
			});
		if (userId !== null) {
			currentUser = await dependencies.userRepository.findUserById(userId);
			currentRoles = currentUser
				? rolesFor(
						currentUser,
						await dependencies.roleRepository.listRoles({ tenantId: null }),
					)
				: [];
		}
	}
	const grantCaller = roleGrantCallerFrom(currentRoles);
	if (request.method === "DELETE" && url.pathname === "/api/sessions") {
		if (rawToken !== null) {
			const hashedToken = await tokenHash(rawToken);
			await dependencies.sessionRepository.deleteSession(hashedToken);
			if (!/^[0-9a-f]{64}$/i.test(rawToken))
				await dependencies.sessionRepository.deleteSession(rawToken);
		}
		return new Response(null, { status: 204 });
	}
	const userPatch = url.pathname.match(/^\/api\/users\/([^/]+)$/);
	if (
		!["/api/me", "/api/sessions", ...tenantPaths, ...importPaths].includes(
			url.pathname,
		) &&
		userPatch === null
	)
		return json({ error: "notFound" }, 404);
	if (currentUser === null || currentUser.accountStatus !== "active")
		return json(
			{
				error: importPaths.includes(url.pathname)
					? "unauthorized"
					: "unauthenticated",
			},
			401,
		);
	if (request.method === "GET" && url.pathname === "/api/me")
		return json({ user: await currentUserShape(currentUser, dependencies) });
	if (userPatch !== null && request.method === "PATCH") {
		if (!featureFlags.has(USER_EDIT_FEATURE_FLAG))
			return json({ error: "notFound" }, 404);
		if (
			!currentRoles.some(
				(role) =>
					role.tenantId === currentUser.tenantId &&
					(role.roleKind === "tenantAdministrator" ||
						role.permissionCodes.includes("registerUser")),
			)
		)
			return json({ error: "forbidden" }, 403);
		const user = await dependencies.userRepository.findUserById(
			userPatch[1] as UserId,
		);
		if (user === null) return json({ error: "notFound" }, 404);
		if (user.tenantId !== currentUser.tenantId)
			return json({ error: "forbidden" }, 403);
		const body = await parse(request);
		if (
			body === null ||
			!Array.isArray(body.roleIds) ||
			!body.roleIds.every(
				(roleId): roleId is string => typeof roleId === "string",
			) ||
			!Array.isArray(body.userOrganizationPositions) ||
			!Array.isArray(body.userOrganizations) ||
			(body.accountStatus !== undefined &&
				body.accountStatus !== "active" &&
				body.accountStatus !== "stopped")
		)
			return json({ error: "invalidRequest" }, 400);
		const assignments = body.userOrganizationPositions;
		const viewableOrganizations = body.userOrganizations;
		if (
			!assignments.every(
				(assignment) =>
					typeof assignment === "object" &&
					assignment !== null &&
					typeof (assignment as Record<string, unknown>).organizationId ===
						"string" &&
					typeof (assignment as Record<string, unknown>).positionId ===
						"string",
			) ||
			!viewableOrganizations.every(
				(organization) =>
					typeof organization === "object" &&
					organization !== null &&
					typeof (organization as Record<string, unknown>).organizationId ===
						"string",
			)
		)
			return json({ error: "invalidRequest" }, 400);
		const viewableOrganizationIds = new Set<string>();
		const assignmentKeys = new Set<string>();
		if (
			viewableOrganizations.some((organization) => {
				const organizationId = (organization as Record<string, string>)
					.organizationId;
				if (viewableOrganizationIds.has(organizationId)) return true;
				viewableOrganizationIds.add(organizationId);
				return false;
			}) ||
			assignments.some((assignment) => {
				const value = assignment as Record<string, string>;
				const key = `${value.organizationId}\u0000${value.positionId}`;
				if (assignmentKeys.has(key)) return true;
				assignmentKeys.add(key);
				return false;
			})
		)
			return json({ error: "invalidRequest" }, 400);
		const [roles, organizations, positions] = await Promise.all([
			dependencies.roleRepository.listRoles({ tenantId: currentUser.tenantId }),
			dependencies.organizationRepository.listOrganizations({
				tenantId: currentUser.tenantId,
			}),
			dependencies.positionRepository.listPositions({
				tenantId: currentUser.tenantId,
			}),
		]);
		const roleIds = body.roleIds as string[];
		const requestedRoles = roles.filter(
			(role) => role.roleId !== undefined && roleIds.includes(role.roleId),
		);
		const callerIsTenantAdministrator = currentRoles.some(
			(role) =>
				role.tenantId === currentUser.tenantId &&
				role.roleKind === "tenantAdministrator",
		);
		const targetHoldsTenantAdministrator = roles.some(
			(role) =>
				role.roleKind === "tenantAdministrator" &&
				user.roleIds.includes(role.roleId as string),
		);
		const requestedKeepsTenantAdministrator = requestedRoles.some(
			(role) => role.roleKind === "tenantAdministrator",
		);
		const roleSetChanges =
			[...roleIds].sort().join("\n") !==
			[...user.roleIds].map(String).sort().join("\n");
		const requestedViewableIds = viewableOrganizations.map(
			(organization) => (organization as Record<string, string>).organizationId,
		);
		const currentViewableOrganizationIds = user.userOrganizations.map(
			(organization) => organization.organizationId,
		);
		const viewableSetChanges =
			[...requestedViewableIds].sort().join("\n") !==
			[...currentViewableOrganizationIds].sort().join("\n");
		const positionSetChanges =
			[...assignments]
				.map(
					(assignment) =>
						`${(assignment as Record<string, string>).organizationId}:${(assignment as Record<string, string>).positionId}`,
				)
				.sort()
				.join("\n") !==
			[...user.userOrganizationPositions]
				.map(
					(assignment) =>
						`${assignment.organizationId}:${assignment.positionId}`,
				)
				.sort()
				.join("\n");
		const callerCanViewAcrossOrganizations = currentRoles.some(
			(role) =>
				role.tenantId === currentUser.tenantId &&
				role.permissionCodes.includes("viewAcrossOrganizations"),
		);
		if (
			requestedRoles.length !== roleIds.length ||
			requestedRoles.some((role) => role.roleKind === "superUser") ||
			requestedRoles
				.filter((role) => !user.roleIds.includes(role.roleId as string))
				.some((role) => !canGrantRole(grantCaller, role)) ||
			(!callerIsTenantAdministrator &&
				positionSetChanges &&
				(user.userId === currentUser.userId ||
					!callerCanViewAcrossOrganizations)) ||
			(!callerIsTenantAdministrator &&
				viewableSetChanges &&
				(user.userId === currentUser.userId ||
					!callerCanViewAcrossOrganizations)) ||
			(!callerIsTenantAdministrator &&
				(targetHoldsTenantAdministrator ||
					roleSetChanges ||
					requestedKeepsTenantAdministrator))
		)
			return json({ error: "forbidden" }, 403);
		const nextAccountStatus: AccountStatus =
			body.accountStatus === undefined
				? user.accountStatus
				: (body.accountStatus as AccountStatus);
		const ownerRoleIds = roles
			.filter((role) => role.roleKind === "tenantAdministrator")
			.map((role) => role.roleId);
		const activeOwnerUserIds =
			nextAccountStatus === "stopped"
				? (
						await dependencies.userRepository.listUsers({
							tenantId: currentUser.tenantId,
						})
					)
						.filter(
							(candidate) =>
								candidate.accountStatus === "active" &&
								candidate.roleIds.some((roleId) =>
									ownerRoleIds.includes(roleId as string),
								),
						)
						.map((candidate) => candidate.userId)
				: [];
		const accountStatusDecision = canChangeUserAccountStatus({
			actor: { userId: currentUser.userId, tenantId: currentUser.tenantId },
			target: user,
			nextStatus: nextAccountStatus,
			activeOwnerUserIds,
		});
		if (!accountStatusDecision.allowed)
			return accountStatusDecision.reason === "self"
				? json({ error: "cannotStopSelf" }, 409)
				: accountStatusDecision.reason === "lastActiveOwner"
					? json({ error: "cannotStopLastActiveOwner" }, 409)
					: json({ error: "forbidden" }, 403);
		const organizationIds = organizations.map(
			(organization) => organization.organizationId,
		);
		const positionIds = positions.map((position) => position.positionId);
		if (
			assignments.some(
				(assignment) =>
					!organizationIds.includes(
						(assignment as Record<string, string>).organizationId,
					) ||
					!positionIds.includes(
						(assignment as Record<string, string>).positionId,
					),
			) ||
			viewableOrganizations.some(
				(organization) =>
					!organizationIds.includes(
						(organization as Record<string, string>).organizationId,
					),
			)
		)
			return json({ error: "forbidden" }, 403);
		const updatedUser: User = {
			...user,
			accountStatus: nextAccountStatus,
			roleIds: roleIds as User["roleIds"],
			userOrganizationPositions: assignments.map((assignment) => ({
				userId: user.userId,
				...(assignment as {
					organizationId: User["userOrganizationPositions"][number]["organizationId"];
					positionId: User["userOrganizationPositions"][number]["positionId"];
				}),
			})),
			userOrganizations: viewableOrganizations.map((organization) => ({
				userId: user.userId,
				organizationId: (
					organization as {
						organizationId: User["userOrganizations"][number]["organizationId"];
					}
				).organizationId,
			})),
		};
		await dependencies.userRepository.updateUserAssignments({
			user: updatedUser,
		});
		return json({
			user: {
				...publicUser(updatedUser),
				...(featureFlags.has(USER_EDIT_FEATURE_FLAG)
					? editableUserFields(updatedUser)
					: {}),
			},
		});
	}
	if (request.method === "GET" && url.pathname === "/api/tenants") {
		if (!isSuper(currentRoles)) return json({ error: "forbidden" }, 403);
		return json({ tenants: await dependencies.tenantRepository.listTenants() });
	}
	if (
		!managedPaths.includes(url.pathname) &&
		!importPaths.includes(url.pathname)
	)
		return json({ error: "notFound" }, 404);
	const superUser = isSuper(currentRoles);
	if (!canManage(currentRoles)) return json({ error: "forbidden" }, 403);
	const tenantId = superUser ? null : currentUser.tenantId;
	if (importPaths.includes(url.pathname)) {
		if (request.method !== "POST")
			return json({ error: "methodNotAllowed" }, 405);
		const body = await parse(request);
		if (
			body === null ||
			typeof body.csvText !== "string" ||
			typeof body.commit !== "boolean"
		)
			return json({ error: "invalidRequest" }, 400);
		const csvText = body.csvText;
		const commit = body.commit;
		const requestedTenantId =
			typeof body.tenantId === "string" ? (body.tenantId as TenantId) : null;
		if (superUser && requestedTenantId === null)
			return json({ error: "invalidRequest" }, 400);
		if (
			!superUser &&
			requestedTenantId !== null &&
			requestedTenantId !== tenantId
		)
			return json({ error: "forbidden" }, 403);
		const targetTenantId = (
			superUser ? requestedTenantId : tenantId
		) as TenantId;
		const [organizations, positions, roles, users] = await Promise.all([
			dependencies.organizationRepository.listOrganizations({
				tenantId: targetTenantId,
			}),
			dependencies.positionRepository.listPositions({
				tenantId: targetTenantId,
			}),
			dependencies.roleRepository.listRoles({ tenantId: targetTenantId }),
			dependencies.userRepository.listUsers({ tenantId: targetTenantId }),
		]);
		const respond = (
			outcome: BulkValidationOutcome<unknown>,
			registered: boolean,
			status: number,
		) =>
			json(
				{ fileErrors: outcome.fileErrors, rows: outcome.rows, registered },
				status,
			);
		const register = async (
			outcome: BulkValidationOutcome<unknown>,
			write: () => Promise<void>,
		) => {
			if (
				outcome.fileErrors.length > 0 ||
				outcome.rows.some((row) => row.status === "error")
			)
				return respond(outcome, false, 422);
			if (!commit) return respond(outcome, false, 200);
			if (outcome.records.length > 0) {
				try {
					await write();
				} catch (error) {
					const message =
						error instanceof Error ? error.message : String(error);
					if (/unique constraint/i.test(message))
						return json({ error: "conflict", registered: false }, 409);
					console.error("bulk import could not be saved", message);
					return json(
						{ error: "internalError", registered: false, rows: outcome.rows },
						500,
					);
				}
			}
			return respond(outcome, true, 201);
		};
		if (url.pathname === "/api/organizations/import") {
			const outcome = validateOrganizationCsv({
				csvText,
				existingOrganizationNames: organizations.map(
					(organization) => organization.organizationName,
				),
			});
			const repository = dependencies.organizationRepository;
			const saveOrganizations = repository.saveOrganizations.bind(repository);
			return register(outcome, () =>
				saveOrganizations(
					outcome.records.map((record) => ({
						...record,
						organizationId: randomHex(12),
						tenantId: targetTenantId,
					})),
				),
			);
		}
		if (url.pathname === "/api/positions/import") {
			const outcome = validatePositionCsv({
				csvText,
				existingPositionNames: positions.map(
					(position) => position.positionName ?? "",
				),
			});
			const repository = dependencies.positionRepository;
			const savePositions = repository.savePositions.bind(repository);
			return register(outcome, () =>
				savePositions(
					outcome.records.map((record) => ({
						...record,
						positionId: randomHex(12) as PositionId,
						tenantId: targetTenantId,
					})),
				),
			);
		}
		const assignableRoles = roles.flatMap((role) =>
			role.roleId !== undefined &&
			(role.tenantId === targetTenantId ||
				(role.tenantId === null && role.roleKind !== "superUser")) &&
			canGrantRole(grantCaller, role)
				? [{ roleId: role.roleId, roleName: role.roleName }]
				: [],
		);
		const csvLoginEmails = validateRows(
			csvText,
			userCsvColumns,
			(values) => ({
				record: values.loginEmail.trim(),
				errors: [],
			}),
			[],
		).records;
		const globalLoginEmails = await Promise.all(
			[...new Set(csvLoginEmails)]
				.filter(Boolean)
				.map(async (loginEmail) =>
					(await dependencies.userRepository.findCredentialByLoginEmail(
						loginEmail,
					)) === null
						? []
						: [loginEmail],
				),
		);
		const outcome = validateUserCsv({
			csvText,
			existingLoginEmails: [
				...users.map((user) => user.loginEmail),
				...globalLoginEmails.flat(),
			],
			roles: assignableRoles,
			tenantRoleNames: roles.flatMap((role) =>
				role.roleName !== undefined ? [role.roleName] : [],
			),
			organizations: organizations.map((organization) => ({
				organizationId: organization.organizationId,
				organizationName: organization.organizationName,
			})),
			positions: positions.flatMap((position) =>
				position.positionId !== undefined && position.positionName !== undefined
					? [
							{
								positionId: position.positionId,
								positionName: position.positionName,
							},
						]
					: [],
			),
		});
		const repository = dependencies.userRepository;
		const saveUsers = repository.saveUsers.bind(repository);
		return register(outcome, async () => {
			const entries = await Promise.all(
				outcome.records.map(async (record) => {
					const userId = randomHex(12) as UserId;
					return {
						user: {
							userId,
							tenantId: targetTenantId,
							displayName: record.displayName,
							loginEmail: record.loginEmail,
							roleIds: [record.roleId as RoleId],
							userOrganizationPositions: record.memberships.map(
								(membership) => ({ userId, ...membership }),
							),
							userOrganizations: [],
							accountStatus: "active" as const,
						},
						passwordHash: await hashPassword(record.password),
					};
				}),
			);
			await saveUsers(entries);
		});
	}
	if (request.method === "GET") {
		if (url.pathname === "/api/users") {
			const users = (
				await dependencies.userRepository.listUsers({ tenantId })
			).filter((user) => tenantId === null || user.tenantId === tenantId);
			const day = usageDayJst(dependencies.now());
			const todayUsageCounts = await Promise.all(
				users.map(async (user) => ({
					userId: user.userId,
					countedOperationCount:
						(
							await dependencies.usageCountRepository.findUsageCount?.({
								userId: user.userId,
								usageDayJst: day,
							})
						)?.countedOperationCount ?? 0,
				})),
			);
			return json({
				users: users.map((user) => ({
					...publicUser(user),
					...(featureFlags.has(USER_EDIT_FEATURE_FLAG)
						? editableUserFields(user)
						: {}),
					loginEmail: user.loginEmail,
					accountStatus: user.accountStatus,
				})),
				...(todayUsageCounts.some(
					({ countedOperationCount }) => countedOperationCount > 0,
				)
					? { todayUsageCounts }
					: {}),
			});
		}
		if (url.pathname === "/api/roles")
			return json({
				roles: await dependencies.roleRepository.listRoles({ tenantId }),
			});
		if (url.pathname === "/api/organizations")
			return json({
				organizations: (
					await dependencies.organizationRepository.listOrganizations({
						tenantId,
					})
				).filter(
					(organization) =>
						tenantId === null || organization.tenantId === tenantId,
				),
			});
		return json({
			positions: (
				await dependencies.positionRepository.listPositions({ tenantId })
			).filter(
				(position) => tenantId === null || position.tenantId === tenantId,
			),
		});
	}
	if (request.method !== "POST") return json({ error: "notFound" }, 404);
	const body = await parse(request);
	if (body === null) return json({ error: "invalidRequest" }, 400);
	const requestedTenantId =
		typeof body.tenantId === "string" ? (body.tenantId as TenantId) : null;
	if (superUser && requestedTenantId === null)
		return json({ error: "invalidRequest" }, 400);
	if (
		!superUser &&
		requestedTenantId !== null &&
		requestedTenantId !== tenantId
	)
		return json({ error: "forbidden" }, 403);
	const targetTenantId = superUser ? requestedTenantId : tenantId;
	if (url.pathname === "/api/users") {
		if (
			typeof body.tenantId !== "string" ||
			typeof body.displayName !== "string" ||
			typeof body.loginEmail !== "string" ||
			typeof body.password !== "string" ||
			!Array.isArray(body.roleIds) ||
			!body.roleIds.every(
				(roleId): roleId is string => typeof roleId === "string",
			)
		)
			return json({ error: "invalidRequest" }, 400);
		if (body.password.length < 8)
			return json(
				{
					error: "passwordTooShort",
					message: "パスワードは 8 文字以上で入力してください",
				},
				400,
			);
		if (tenantId !== null && body.tenantId !== tenantId)
			return json({ error: "forbidden" }, 403);
		if (
			(await dependencies.userRepository.findCredentialByLoginEmail(
				body.loginEmail,
			)) !== null
		)
			return json(
				{
					error: "loginEmailAlreadyUsed",
					message: "このメールは登録済みです",
				},
				409,
			);
		const requestedRoleIds = body.roleIds as string[];
		const availableRoles = await dependencies.roleRepository.listRoles({
			tenantId,
		});
		const requestedRoles = availableRoles.filter(
			(role) =>
				role.roleId !== undefined &&
				requestedRoleIds.includes(role.roleId) &&
				(tenantId === null ||
					role.tenantId === tenantId ||
					(role.tenantId === null && role.roleKind !== "superUser")),
		);
		if (
			requestedRoles.length !== requestedRoleIds.length ||
			requestedRoles.some((role) => !canGrantRole(grantCaller, role))
		)
			return json({ error: "forbidden" }, 403);
		const assignments = Array.isArray(body.userOrganizationPositions)
			? body.userOrganizationPositions
			: [];
		if (
			!assignments.every(
				(assignment) =>
					typeof assignment === "object" &&
					assignment !== null &&
					typeof (assignment as Record<string, unknown>).organizationId ===
						"string" &&
					typeof (assignment as Record<string, unknown>).positionId ===
						"string",
			)
		)
			return json({ error: "invalidRequest" }, 400);
		const [organizations, positions] = await Promise.all([
			dependencies.organizationRepository.listOrganizations({
				tenantId: targetTenantId,
			}),
			dependencies.positionRepository.listPositions({
				tenantId: targetTenantId,
			}),
		]);
		if (
			assignments.some(
				(assignment) =>
					!organizations.some(
						(organization) =>
							organization.organizationId ===
							(assignment as Record<string, string>).organizationId,
					) ||
					!positions.some(
						(position) =>
							position.positionId ===
							(assignment as Record<string, string>).positionId,
					),
			)
		)
			return json({ error: "forbidden" }, 403);
		const user: User = {
			userId: randomHex(12) as UserId,
			tenantId: body.tenantId as TenantId,
			displayName: body.displayName,
			loginEmail: body.loginEmail,
			roleIds: body.roleIds as string[],
			userOrganizationPositions:
				assignments as User["userOrganizationPositions"],
			userOrganizations: [],
			accountStatus: "active",
		};
		await dependencies.userRepository.saveUser({
			user,
			passwordHash: await hashPassword(body.password),
		});
		return json(
			{
				user: {
					...publicUser(user),
					...(featureFlags.has(USER_EDIT_FEATURE_FLAG)
						? editableUserFields(user)
						: {}),
				},
			},
			201,
		);
	}
	if (url.pathname === "/api/roles") {
		if (typeof body.roleName !== "string" || body.roleName.trim() === "")
			return json({ error: "invalidRequest" }, 400);
		if (targetTenantId === null) return json({ error: "invalidRequest" }, 400);
		const permissionCodes = Array.isArray(body.permissionCodes)
			? [...(body.permissionCodes as Role["permissionCodes"])]
			: [];
		if (!canCreateRoleWithPermissions(grantCaller, permissionCodes))
			return json({ error: "forbidden" }, 403);
		const result = createTenantDefinedRole({
			tenantId: targetTenantId,
			roleName: body.roleName,
			permissionCodes,
		});
		if (result.status === "error")
			return json({ error: "invalidRequest" }, 400);
		result.role.roleId = crypto.randomUUID();
		await dependencies.roleRepository.saveRole(result.role);
		return json({ role: result.role }, 201);
	}
	if (url.pathname === "/api/organizations") {
		if (typeof body.organizationName !== "string" || targetTenantId === null)
			return json({ error: "invalidRequest" }, 400);
		const organizationNames = (
			await dependencies.organizationRepository.listOrganizations({
				tenantId: targetTenantId,
			})
		).map((organization) => organization.organizationName);
		const nameResult = validateTenantUniqueName({
			label: "組織名",
			name: body.organizationName,
			existingNames: organizationNames,
		});
		if (nameResult.status === "error")
			return json(
				{ error: nameResult.error.code, message: nameResult.error.message },
				400,
			);
		const organization = {
			organizationId: randomHex(12),
			tenantId: targetTenantId,
			organizationName: nameResult.name,
		};
		await dependencies.organizationRepository.saveOrganization(organization);
		return json({ organization }, 201);
	}
	if (targetTenantId === null || typeof body.positionRank !== "number")
		return json({ error: "invalidRequest" }, 400);
	const positionNames = (
		await dependencies.positionRepository.listPositions({
			tenantId: targetTenantId,
		})
	).flatMap((position) =>
		position.positionName !== undefined ? [position.positionName] : [],
	);
	const nameResult = validateTenantUniqueName({
		label: "役職名",
		name: typeof body.positionName === "string" ? body.positionName : "",
		existingNames: positionNames,
	});
	if (nameResult.status === "error")
		return json(
			{ error: nameResult.error.code, message: nameResult.error.message },
			400,
		);
	const position = {
		positionId: randomHex(12),
		tenantId: targetTenantId,
		positionRank: body.positionRank,
		positionName: nameResult.name,
	};
	await dependencies.positionRepository.savePosition(position);
	return json({ position }, 201);
};
