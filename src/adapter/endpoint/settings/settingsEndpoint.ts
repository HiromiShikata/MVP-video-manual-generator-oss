import { tokenFrom, tokenHash } from "../../../application/sessionToken";
import {
	hashPassword,
	verifyPassword,
} from "../../../domain/account/hashPassword";
import type { Role } from "../../../domain/role/Role";
import type { RoleRepository } from "../../../domain/role/RoleRepository";
import type { TenantRepository } from "../../../domain/tenant/TenantRepository";
import type { UserDirectory } from "../../../domain/usecase/ports";
import type { User } from "../../../domain/user/User";
import type { UserRepository } from "../../../domain/user/UserRepository";

export type SettingsEndpointDependencies = {
	viewerResolver: (request: Request) => Promise<User | null>;
	userRepository: Pick<UserRepository, "findCredentialByLoginEmail"> & {
		updateDisplayName(input: {
			userId: User["userId"];
			displayName: string;
		}): Promise<void>;
		updatePasswordHash(input: {
			userId: User["userId"];
			passwordHash: string;
		}): Promise<void>;
	};
	tenantRepository: Pick<TenantRepository, "findTenantById"> & {
		updateTenantName(input: {
			tenantId: User["tenantId"];
			tenantName: string;
		}): Promise<void>;
	};
	roleRepository: Pick<RoleRepository, "listRoles">;
	userDirectory: Pick<UserDirectory, "listSuperUserRoles">;
	sessionRepository: {
		deleteOtherSessionsOfUser(input: {
			userId: User["userId"];
			keepSessionTokenHash: string;
		}): Promise<void>;
	};
};

const invalidRequest = () =>
	Response.json({ error: "invalidRequest" }, { status: 400 });
const readBody = async (
	request: Request,
): Promise<Record<string, unknown> | null> => {
	try {
		const body: unknown = await request.json();
		return typeof body === "object" && body !== null
			? (body as Record<string, unknown>)
			: null;
	} catch {
		return null;
	}
};
const validLength = (value: string, maximum: number) => {
	const length = [...value].length;
	return length >= 1 && length <= maximum;
};

export const handleSettingsRequest = async (
	request: Request,
	dependencies: SettingsEndpointDependencies,
): Promise<Response | null> => {
	const pathname = new URL(request.url).pathname;
	if (!pathname.startsWith("/api/settings")) return null;
	const viewer = await dependencies.viewerResolver(request);
	if (viewer === null || viewer.accountStatus !== "active")
		return Response.json({ error: "unauthenticated" }, { status: 401 });
	const roles = await dependencies.roleRepository.listRoles({
		tenantId: viewer.tenantId,
	});
	const superUserRoles = await dependencies.userDirectory.listSuperUserRoles();
	const isOwner = (role: Role) =>
		role.roleId !== undefined && viewer.roleIds.includes(role.roleId);
	const owner =
		roles.some(
			(role) => role.roleKind === "tenantAdministrator" && isOwner(role),
		) || superUserRoles.some(isOwner);
	if (request.method === "GET" && pathname === "/api/settings") {
		const tenant = owner
			? await dependencies.tenantRepository.findTenantById(viewer.tenantId)
			: null;
		return Response.json({
			displayName: viewer.displayName,
			tenantName: tenant?.tenantName ?? null,
		});
	}
	if (request.method !== "PUT")
		return Response.json({ error: "notFound" }, { status: 404 });
	const body = await readBody(request);
	if (pathname === "/api/settings/display-name") {
		if (typeof body?.displayName !== "string") return invalidRequest();
		const displayName = body.displayName.trim();
		if (!validLength(displayName, 50))
			return Response.json({ error: "invalidDisplayName" }, { status: 400 });
		await dependencies.userRepository.updateDisplayName({
			userId: viewer.userId,
			displayName,
		});
		return Response.json({ displayName });
	}
	if (pathname === "/api/settings/tenant-name") {
		if (!owner) return Response.json({ error: "forbidden" }, { status: 403 });
		if (typeof body?.tenantName !== "string") return invalidRequest();
		const tenantName = body.tenantName.trim();
		if (!validLength(tenantName, 100))
			return Response.json({ error: "invalidTenantName" }, { status: 400 });
		await dependencies.tenantRepository.updateTenantName({
			tenantId: viewer.tenantId,
			tenantName,
		});
		return Response.json({ tenantName });
	}
	if (pathname === "/api/settings/password") {
		if (
			typeof body?.currentPassword !== "string" ||
			typeof body?.newPassword !== "string"
		)
			return invalidRequest();
		if ([...body.newPassword].length < 8)
			return Response.json({ error: "invalidNewPassword" }, { status: 400 });
		const credentials =
			await dependencies.userRepository.findCredentialByLoginEmail(
				viewer.loginEmail,
			);
		if (
			credentials === null ||
			!(await verifyPassword({
				password: body.currentPassword,
				passwordHash: credentials.passwordHash,
			}))
		)
			return Response.json(
				{ error: "currentPasswordMismatch" },
				{ status: 403 },
			);
		const passwordHash = await hashPassword(body.newPassword);
		await dependencies.userRepository.updatePasswordHash({
			userId: viewer.userId,
			passwordHash,
		});
		const token = tokenFrom(request);
		if (token !== null)
			await dependencies.sessionRepository.deleteOtherSessionsOfUser({
				userId: viewer.userId,
				keepSessionTokenHash: await tokenHash(token),
			});
		return new Response(null, { status: 204 });
	}
	return Response.json({ error: "notFound" }, { status: 404 });
};
