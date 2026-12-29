import { clientIpAddressOf } from "../application/clientIpAddress";
import type { AuditLogEntryRepository } from "../domain/auditLog/AuditLogEntry";
import { auditLogRouteOf } from "../domain/auditLog/auditLogRouteOf";
import type { UtcIso8601 } from "../domain/shared/UtcIso8601";
import type { User } from "../domain/user/User";
export const recordDataChangeAuditLog = async (input: {
	request: Request;
	response: Response;
	viewer: User | null;
	auditLogEntryRepository: AuditLogEntryRepository;
	now: () => UtcIso8601;
	auditLogEntryIdOf: () => string;
	allowSessionRoutes?: boolean;
}): Promise<void> => {
	const { request, response, viewer } = input;
	const url = new URL(request.url);
	if (
		viewer === null ||
		request.method === "GET" ||
		request.method === "HEAD" ||
		!url.pathname.startsWith("/api/") ||
		(!input.allowSessionRoutes && url.pathname.startsWith("/api/sessions")) ||
		/^PUT \/api\/recordings\/[^/]+\/(segments|audio|frames)\/[^/]+$/.test(
			`${request.method} ${url.pathname}`,
		)
	)
		return;
	const route = auditLogRouteOf(request.method, url.pathname);
	try {
		await input.auditLogEntryRepository.saveAuditLogEntry({
			auditLogEntryId: input.auditLogEntryIdOf(),
			tenantId: viewer.tenantId,
			actorUserId: viewer.userId,
			...route,
			result: response.status < 400 ? "succeeded" : "failed",
			occurredAt: input.now(),
			clientIpAddress: clientIpAddressOf(request),
		});
	} catch (error) {
		console.error(error);
	}
};
