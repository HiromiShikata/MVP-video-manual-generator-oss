import type { User } from "../../../domain/user/User";
import {
	createManualUsageCreateUseCase,
	createManualUsageSummaryGetUseCase,
	type ManualUsageUseCaseDependencies,
} from "../../../usecase/manual/manualUsage";

export type ManualUsageEndpointDependencies = ManualUsageUseCaseDependencies & {
	viewerResolver: (request: Request) => Promise<User | null>;
};

const json = (body: unknown, status = 200): Response =>
	Response.json(body, { status });

const readJsonObject = async (
	request: Request,
): Promise<Record<string, unknown> | null> => {
	try {
		const body: unknown = await request.json();
		return typeof body === "object" && body !== null && !Array.isArray(body)
			? (body as Record<string, unknown>)
			: null;
	} catch {
		return null;
	}
};

export const isManualUsagePath = (path: string): boolean =>
	path.startsWith("/api/manuals/") &&
	(path.endsWith("/usage-summary") ||
		(path.includes("/versions/") && path.endsWith("/usages")));

const usageResultOf = (value: unknown): "completed" | "stuck" | null =>
	value === "completed" || value === "stuck" ? value : null;

const handleCreateUsage = async (
	request: Request,
	deps: ManualUsageEndpointDependencies,
	viewer: User,
	path: string,
): Promise<Response> => {
	const body = await readJsonObject(request);
	const usageResult = usageResultOf(body?.usageResult);
	const stuckStepNumber = body?.stuckStepNumber;
	if (
		usageResult === null ||
		!(stuckStepNumber === null || typeof stuckStepNumber === "number")
	)
		return json({ error: "badRequest" }, 400);
	const result = await createManualUsageCreateUseCase(deps)({
		viewer,
		manualId: path.split("/")[3] ?? "",
		manualVersionNumber: Number(path.split("/")[5]),
		usageResult,
		stuckStepNumber,
	});
	switch (result.status) {
		case "ok":
			return json({ manualUsageId: result.manualUsageId }, 201);
		case "notFound":
			return json({ error: "notFound" }, 404);
		case "forbidden":
			return json({ error: "notAllowed" }, 403);
		case "badRequest":
			return json({ error: "badRequest", reason: result.reason }, 400);
	}
};

const handleSummaryGet = async (
	deps: ManualUsageEndpointDependencies,
	viewer: User,
	path: string,
): Promise<Response> => {
	const result = await createManualUsageSummaryGetUseCase(deps)({
		viewer,
		manualId: path.split("/")[3] ?? "",
	});
	switch (result.status) {
		case "ok":
			return json({
				manualId: result.manualId,
				readerCount: result.readerCount,
				usageUserCount: result.usageUserCount,
				usageCount: result.usageCount,
				mostFrequentStuckStepNumber: result.mostFrequentStuckStepNumber,
				mostFrequentStuckCount: result.mostFrequentStuckCount,
			});
		case "notFound":
			return json({ error: "notFound" }, 404);
		case "forbidden":
			return json({ error: "notAllowed" }, 403);
	}
};

export const handleManualUsageRequest = async (
	request: Request,
	deps: ManualUsageEndpointDependencies,
): Promise<Response | null> => {
	const path = new URL(request.url).pathname;
	if (!isManualUsagePath(path)) return null;
	const viewer = await deps.viewerResolver(request);
	if (viewer === null) return json({ error: "unauthorized" }, 401);
	if (request.method === "POST" && path.endsWith("/usages"))
		return handleCreateUsage(request, deps, viewer, path);
	if (request.method === "GET" && path.endsWith("/usage-summary"))
		return handleSummaryGet(deps, viewer, path);
	return new Response(null, { status: 405 });
};
