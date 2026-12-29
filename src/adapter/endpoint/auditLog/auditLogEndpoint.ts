import type { AuditLogEntryRepository } from "../../../domain/auditLog/AuditLogEntry";
import { auditLogEntriesToCsv } from "../../../domain/auditLog/auditLogCsv";
import type { RoleRepository } from "../../../domain/role/RoleRepository";
import type { UserDirectory } from "../../../domain/usecase/ports";
import type { User } from "../../../domain/user/User";

const json = (body: unknown, status = 200) => Response.json(body, { status });
export const handleAuditLogRequest = async (
	request: Request,
	dependencies: {
		viewerResolver: (request: Request) => Promise<User | null>;
		roleRepository: RoleRepository;
		auditLogEntryRepository: AuditLogEntryRepository;
		userDirectory: UserDirectory;
	},
): Promise<Response | null> => {
	const url = new URL(request.url);
	if (
		request.method !== "GET" ||
		!["/api/audit-logs", "/api/audit-logs/csv"].includes(url.pathname)
	)
		return null;
	const viewer = await dependencies.viewerResolver(request);
	if (viewer === null) return json({ error: "unauthenticated" }, 401);
	const roles = await dependencies.roleRepository.listRoles({
		tenantId: viewer.tenantId,
	});
	const roleIds = new Set(viewer.roleIds);
	if (
		!roles
			.filter((role) => role.roleId !== undefined && roleIds.has(role.roleId))
			.some((role) => role.permissionCodes.includes("viewAuditLog"))
	)
		return json({ error: "forbidden" }, 403);
	const includeUnassigned = roles.some(
		(role) =>
			role.roleId !== undefined &&
			roleIds.has(role.roleId) &&
			role.roleKind === "superUser",
	);
	const date = (key: string) => {
		const value = url.searchParams.get(key);
		if (value === null) return undefined;
		return Number.isNaN(Date.parse(value)) ? null : value;
	};
	const from = date("from");
	const to = date("to");
	const integer = (
		key: string,
		fallback: number,
		minimum: number,
		maximum?: number,
	) => {
		const value = url.searchParams.get(key);
		if (value === null) return fallback;
		if (!/^\d+$/.test(value)) return null;
		const parsed = Number(value);
		return parsed < minimum || (maximum !== undefined && parsed > maximum)
			? null
			: parsed;
	};
	const limit = integer("limit", 50, 1, 200);
	const offset = integer("offset", 0, 0);
	if (from === null || to === null || limit === null || offset === null)
		return json({ error: "invalidRequest" }, 400);
	const actorUserId = url.searchParams.get("userId") ?? undefined;
	const operation = url.searchParams.get("operation") ?? undefined;
	const filter = {
		tenantId: viewer.tenantId,
		includeUnassigned,
		...(from === undefined ? {} : { from: from as never }),
		...(to === undefined ? {} : { to: to as never }),
		...(actorUserId === undefined ? {} : { actorUserId: actorUserId as never }),
		...(operation === undefined ? {} : { operation }),
		limit,
		offset,
	};
	if (url.pathname.endsWith("/csv")) {
		const entries = [];
		let pageOffset = 0;
		while (true) {
			const page =
				await dependencies.auditLogEntryRepository.listAuditLogEntries({
					...filter,
					limit: 200,
					offset: pageOffset,
				});
			entries.push(...page);
			if (page.length < 200) break;
			pageOffset += 200;
		}
		return new Response(auditLogEntriesToCsv(entries), {
			headers: {
				"content-type": "text/csv; charset=utf-8",
				"content-disposition": 'attachment; filename="audit-logs.csv"',
			},
		});
	}
	const listUsers =
		dependencies.userDirectory.listUsersByTenantId !== undefined
			? (tenantId: User["tenantId"]) =>
					dependencies.userDirectory.listUsersByTenantId(tenantId)
			: (tenantId: User["tenantId"]) =>
					(
						dependencies.userDirectory as UserDirectory & {
							listUsers?: (tenantId: User["tenantId"]) => Promise<User[]>;
						}
					).listUsers?.(tenantId) ?? Promise.resolve([]);
	const [entries, operations, actors] = await Promise.all([
		dependencies.auditLogEntryRepository.listAuditLogEntries(filter),
		dependencies.auditLogEntryRepository.listAuditLogOperations(
			viewer.tenantId,
			includeUnassigned,
		),
		listUsers(viewer.tenantId),
	]);
	const names = new Map(
		actors.map((actor) => [actor.userId, actor.displayName]),
	);
	return json({
		entries: entries.map((entry) => ({
			auditLogEntryId: entry.auditLogEntryId,
			occurredAt: entry.occurredAt,
			actorUserId: entry.actorUserId,
			actorDisplayName:
				entry.actorUserId === null
					? null
					: (names.get(entry.actorUserId) ?? null),
			operation: entry.operation,
			targetKind: entry.targetKind,
			targetId: entry.targetId,
			result: entry.result,
			clientIpAddress: entry.clientIpAddress,
		})),
		operations,
		actors: actors.map((actor) => ({
			userId: actor.userId,
			displayName: actor.displayName,
		})),
	});
};
