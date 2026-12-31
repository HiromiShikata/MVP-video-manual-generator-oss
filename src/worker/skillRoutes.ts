import { D1ManualLookup } from "../adapter/d1/D1ManualLookup";
import { D1ManualQuestionRepository } from "../adapter/d1/D1ManualQuestionRepository";
import { D1ManualReadingRepository } from "../adapter/d1/D1ManualReadingRepository";
import { D1ManualRepository } from "../adapter/d1/D1ManualRepository";
import { D1OrganizationRepository } from "../adapter/d1/D1OrganizationRepository";
import { D1SkillAssessmentRepository } from "../adapter/d1/D1SkillAssessmentRepository";
import type { D1SkillDatabase } from "../adapter/d1/D1SkillDatabase";
import { D1SkillRepository } from "../adapter/d1/D1SkillRepository";
import { D1SkillSharingRequestRepository } from "../adapter/d1/D1SkillSharingRequestRepository";
import { D1SkillWorkOccurrenceRepository } from "../adapter/d1/D1SkillWorkOccurrenceRepository";
import { D1UserDirectory } from "../adapter/d1/D1UserDirectory";
import { D1WorkAnalysisWorkReader } from "../adapter/d1/D1WorkAnalysisWorkReader";
import type { ManualUsageRepository } from "../domain/manual/ManualUsageRepository";
import type { UtcIso8601 } from "../domain/shared/UtcIso8601";
import type { User } from "../domain/user/User";
import type { ManualDocumentStore } from "../usecase/manual/manualPorts";
import {
	createManualQuestionAnswerUseCase,
	createManualQuestionCreateUseCase,
	createManualQuestionListUseCase,
	createManualQuestionUnansweredListUseCase,
	createManualReadingCreateUseCase,
	createManualReadingStatusGetUseCase,
	createManualReadingStatusListUseCase,
} from "../usecase/skill/manualUseCases";
import { createSkillAssessmentCreateUseCase } from "../usecase/skill/SkillAssessmentCreateUseCase";
import { createSkillAssessmentExportUseCase } from "../usecase/skill/SkillAssessmentExportUseCase";
import { createSkillCreateUseCase } from "../usecase/skill/SkillCreateUseCase";
import { createSkillGetUseCase } from "../usecase/skill/SkillGetUseCase";
import { createSkillListUseCase } from "../usecase/skill/SkillListUseCase";
import { createSkillSharingRequestCreateUseCase } from "../usecase/skill/SkillSharingRequestCreateUseCase";
import { createSkillWorkAddUseCase } from "../usecase/skill/SkillWorkAddUseCase";
import { createSkillWorkRemoveUseCase } from "../usecase/skill/SkillWorkRemoveUseCase";
import { createUserSkillListUseCase } from "../usecase/skill/UserSkillListUseCase";

const json = (body: unknown, status = 200) => Response.json(body, { status });
const resultResponse = (
	result: { status: string; [key: string]: unknown },
	successStatus = 200,
) =>
	result.status === "ok"
		? successStatus === 204
			? new Response(null, { status: 204 })
			: json(
					Object.fromEntries(
						Object.entries(result).filter(([key]) => key !== "status"),
					),
					successStatus,
				)
		: json(
				{
					error:
						result.status === "badRequest"
							? (result.reason ?? "badRequest")
							: result.status,
				},
				result.status === "notFound"
					? 404
					: result.status === "forbidden"
						? 403
						: result.status === "conflict"
							? 409
							: 400,
			);
const readJson = async (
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
const isStringArray = (value: unknown): value is string[] =>
	Array.isArray(value) && value.every((item) => typeof item === "string");

export const isSkillMapPath = (path: string): boolean =>
	path === "/api/skills" ||
	path.startsWith("/api/skills/") ||
	(path.startsWith("/api/users/") && path.endsWith("/skills")) ||
	path === "/api/skill-assessments/export" ||
	path === "/api/manual-reading-statuses" ||
	path === "/api/manual-questions" ||
	(path.startsWith("/api/manuals/") &&
		(path.endsWith("/readings") ||
			path.endsWith("/reading-status") ||
			path.endsWith("/questions"))) ||
	path.startsWith("/api/manual-questions/");

export const handleSkillRequest = async (
	request: Request,
	input: {
		database: D1SkillDatabase;
		manualDocumentStore: ManualDocumentStore;
		viewerResolver: (request: Request) => Promise<User | null>;
		manualUsageRepository?: ManualUsageRepository;
		now?: () => UtcIso8601;
	},
): Promise<Response | null> => {
	if (!isSkillMapPath(new URL(request.url).pathname)) return null;
	const viewer = await input.viewerResolver(request);
	if (viewer === null) return json({ error: "unauthorized" }, 401);
	const isReadingRoute =
		request.method === "POST" &&
		pathMatchesReadingRoute(new URL(request.url).pathname);
	const body =
		request.method === "POST" && !isReadingRoute ? await readJson(request) : {};
	if (request.method === "POST" && body === null)
		return json({ error: "badRequest" }, 400);
	const deps = {
		skillRepository: new D1SkillRepository(input.database),
		skillAssessmentRepository: new D1SkillAssessmentRepository(input.database),
		skillSharingRequestRepository: new D1SkillSharingRequestRepository(
			input.database,
		),
		skillWorkOccurrenceRepository: new D1SkillWorkOccurrenceRepository(
			input.database,
		),
		manualQuestionRepository: new D1ManualQuestionRepository(input.database),
		manualReadingRepository: new D1ManualReadingRepository(input.database),
		manualDocumentStore: input.manualDocumentStore,
		manualUsageRepository: input.manualUsageRepository,
		manualLookup: new D1ManualLookup(input.database),
		manualRepository: new D1ManualRepository(input.database),
		organizationRepository: new D1OrganizationRepository(input.database),
		userDirectory: new D1UserDirectory(input.database),
		workLookup: new D1WorkAnalysisWorkReader(input.database),
		now: input.now ?? (() => new Date().toISOString() as UtcIso8601),
		newId: () => crypto.randomUUID(),
	};
	const url = new URL(request.url);
	const path = url.pathname;
	const id = (prefix: string) => path.slice(prefix.length).split("/")[0];
	if (request.method === "GET" && path === "/api/skills")
		return resultResponse(
			await createSkillListUseCase(deps)({
				viewer,
				organizationId: url.searchParams.get("organizationId"),
			}),
		);
	if (
		request.method === "POST" &&
		path === "/api/skills" &&
		typeof body?.skillName === "string" &&
		isStringArray(body.workIds)
	)
		return resultResponse(
			await createSkillCreateUseCase(deps)({
				viewer,
				skillName: body.skillName,
				workIds: body.workIds,
			}),
			201,
		);
	if (
		request.method === "GET" &&
		path.startsWith("/api/skills/") &&
		!path.includes("/works") &&
		!path.includes("/assessments") &&
		!path.includes("/sharing-requests")
	)
		return resultResponse(
			await createSkillGetUseCase(deps)({
				viewer,
				skillId: id("/api/skills/"),
			}),
		);
	if (
		request.method === "POST" &&
		path.startsWith("/api/skills/") &&
		path.endsWith("/sharing-requests") &&
		typeof body?.recipientUserId === "string"
	)
		return resultResponse(
			await createSkillSharingRequestCreateUseCase(deps)({
				viewer,
				skillId: path.split("/")[3] ?? "",
				recipientUserId: body.recipientUserId,
			}),
			201,
		);
	if (
		path.startsWith("/api/skills/") &&
		path.endsWith("/works") &&
		request.method === "POST" &&
		isStringArray(body?.workIds)
	)
		return resultResponse(
			await createSkillWorkAddUseCase(deps)({
				viewer,
				skillId: id("/api/skills/"),
				workIds: body.workIds,
			}),
		);
	if (
		path.startsWith("/api/skills/") &&
		path.includes("/works/") &&
		request.method === "DELETE"
	)
		return resultResponse(
			await createSkillWorkRemoveUseCase(deps)({
				viewer,
				skillId: path.split("/")[3] ?? "",
				workId: path.split("/")[5] ?? "",
			}),
			204,
		);
	if (
		path.startsWith("/api/skills/") &&
		path.endsWith("/assessments") &&
		request.method === "POST" &&
		typeof body?.assessedUserId === "string" &&
		(body.assessmentKind === "selfReport" ||
			body.assessmentKind === "supervisorConfirmation") &&
		typeof body.skillLevel === "number" &&
		(body.commentText === null || typeof body.commentText === "string")
	)
		return resultResponse(
			await createSkillAssessmentCreateUseCase(deps)({
				viewer,
				skillId: path.split("/")[3] ?? "",
				assessedUserId: body.assessedUserId,
				assessmentKind: body.assessmentKind,
				skillLevel: body.skillLevel,
				commentText: body.commentText,
			}),
			201,
		);
	if (
		request.method === "GET" &&
		path.startsWith("/api/users/") &&
		path.endsWith("/skills")
	)
		return resultResponse(
			await createUserSkillListUseCase(deps)({
				viewer,
				userId: path.split("/")[3] ?? "",
			}),
		);
	if (request.method === "GET" && path === "/api/skill-assessments/export") {
		const result = await createSkillAssessmentExportUseCase(deps)({
			viewer,
			organizationId: url.searchParams.get("organizationId"),
		});
		return result.status === "ok"
			? new Response(`\uFEFF${result.csv}`, {
					headers: { "content-type": "text/csv; charset=utf-8" },
				})
			: resultResponse(result);
	}
	if (
		request.method === "POST" &&
		path.includes("/versions/") &&
		path.endsWith("/readings") &&
		typeof body?.manualVersionNumber === "undefined"
	)
		return resultResponse(
			await createManualReadingCreateUseCase(deps)({
				viewer,
				manualId: path.split("/")[3] ?? "",
				manualVersionNumber: Number(path.split("/")[5]),
			}),
			201,
		);
	if (request.method === "GET" && path.endsWith("/reading-status"))
		return resultResponse(
			await createManualReadingStatusGetUseCase(deps)({
				viewer,
				manualId: path.split("/")[3] ?? "",
			}),
		);
	if (request.method === "GET" && path === "/api/manual-reading-statuses")
		return resultResponse(
			await createManualReadingStatusListUseCase(deps)({ viewer }),
		);
	if (
		request.method === "GET" &&
		path.startsWith("/api/manuals/") &&
		path.endsWith("/questions")
	)
		return resultResponse(
			await createManualQuestionListUseCase(deps)({
				viewer,
				manualId: path.split("/")[3] ?? "",
			}),
		);
	if (
		request.method === "POST" &&
		path.startsWith("/api/manuals/") &&
		path.endsWith("/questions") &&
		typeof body?.manualVersionNumber === "number" &&
		typeof body.stepNumber === "number" &&
		typeof body.questionText === "string"
	)
		return resultResponse(
			await createManualQuestionCreateUseCase(deps)({
				viewer,
				manualId: path.split("/")[3] ?? "",
				manualVersionNumber: body.manualVersionNumber,
				stepNumber: body.stepNumber,
				questionText: body.questionText,
			}),
			201,
		);
	if (
		request.method === "POST" &&
		path.startsWith("/api/manual-questions/") &&
		path.endsWith("/answer") &&
		typeof body?.answerText === "string"
	)
		return resultResponse(
			await createManualQuestionAnswerUseCase(deps)({
				viewer,
				manualQuestionId: path.split("/")[3] ?? "",
				answerText: body.answerText,
			}),
		);
	if (request.method === "GET" && path === "/api/manual-questions")
		return resultResponse(
			await createManualQuestionUnansweredListUseCase(deps)({ viewer }),
		);
	return json({ error: "badRequest" }, 400);
};

const pathMatchesReadingRoute = (path: string): boolean =>
	path.startsWith("/api/manuals/") &&
	path.includes("/versions/") &&
	path.endsWith("/readings");
