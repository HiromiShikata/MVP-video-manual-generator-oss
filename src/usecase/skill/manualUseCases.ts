import { canAnswerManualQuestion } from "../../domain/permission/skillProficiencyPermission";
import type { ManualQuestion } from "../../domain/skill/ManualQuestion";
import {
	answerManualQuestion,
	createManualQuestion,
} from "../../domain/skill/ManualQuestion";
import { createManualReading } from "../../domain/skill/ManualReading";
import type { User } from "../../domain/user/User";
import {
	active,
	directoryData,
	type SkillUseCaseDependencies,
} from "./skillSupport";

const manualContext = async (
	deps: SkillUseCaseDependencies,
	viewer: User,
	manualId: string,
) => {
	const manual =
		(await deps.manualLookup?.findManualById({
			manualId: manualId as never,
		})) ?? null;
	const tenantId =
		(await deps.manualLookup?.findManualTenantId({
			manualId: manualId as never,
		})) ?? null;
	return manual === null || tenantId !== viewer.tenantId
		? null
		: { manual, tenantId };
};

const versions = async (deps: SkillUseCaseDependencies, manualId: string) =>
	deps.manualRepository?.listManualVersionsByManualId({
		manualId: manualId as never,
	}) ?? [];

export const createManualReadingCreateUseCase =
	(deps: SkillUseCaseDependencies) =>
	async (input: {
		viewer: User;
		manualId: string;
		manualVersionNumber: number;
	}) => {
		if (!active(input.viewer)) return { status: "forbidden" as const };
		const context = await manualContext(deps, input.viewer, input.manualId);
		if (context === null) return { status: "notFound" as const };
		const manualVersions = await versions(deps, input.manualId);
		if (
			!manualVersions.some(
				(version) => version.manualVersionNumber === input.manualVersionNumber,
			)
		)
			return { status: "notFound" as const };
		const created = createManualReading({
			manualId: input.manualId as never,
			manualVersionNumber: input.manualVersionNumber,
			readerUserId: input.viewer.userId,
			completedAt: deps.now(),
		});
		if (created.status === "error")
			return { status: "badRequest" as const, reason: created.reason };
		await deps.manualReadingRepository?.saveManualReading({
			tenantId: input.viewer.tenantId,
			reading: created.reading,
		});
		return { status: "ok" as const, readAt: created.reading.completedAt };
	};

export const createManualReadingStatusGetUseCase =
	(deps: SkillUseCaseDependencies) =>
	async (input: { viewer: User; manualId: string }) => {
		if (!active(input.viewer)) return { status: "forbidden" as const };
		if ((await manualContext(deps, input.viewer, input.manualId)) === null)
			return { status: "notFound" as const };
		const manualVersions = await versions(deps, input.manualId);
		if (manualVersions.length === 0) return { status: "notFound" as const };
		const currentVersionNumber = Math.max(
			...manualVersions.map((version) => version.manualVersionNumber),
		);
		const readings =
			(await deps.manualReadingRepository?.listManualReadings({
				tenantId: input.viewer.tenantId,
				manualId: input.manualId as never,
			})) ?? [];
		const reading = readings
			.filter((item) => item.readerUserId === input.viewer.userId)
			.sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt))[0];
		return {
			status: "ok" as const,
			currentVersionNumber,
			viewerReadAt:
				reading && reading.manualVersionNumber === currentVersionNumber
					? reading.completedAt
					: null,
		};
	};

export const createManualReadingStatusListUseCase =
	(deps: SkillUseCaseDependencies) => async (input: { viewer: User }) => {
		if (!active(input.viewer)) return { status: "forbidden" as const };
		const manuals =
			(await deps.manualLookup?.listManualsByTenantId?.({
				tenantId: input.viewer.tenantId,
			})) ?? [];
		const readingStatuses = [];
		for (const manual of manuals) {
			const manualVersions = await versions(deps, manual.manualId);
			if (manualVersions.length === 0) continue;
			const currentVersionNumber = Math.max(
				...manualVersions.map((version) => version.manualVersionNumber),
			);
			const readings =
				(await deps.manualReadingRepository?.listManualReadings({
					tenantId: input.viewer.tenantId,
					manualId: manual.manualId as never,
				})) ?? [];
			const reading = readings.find(
				(item) =>
					item.readerUserId === input.viewer.userId &&
					item.manualVersionNumber === currentVersionNumber,
			);
			readingStatuses.push({
				manualId: manual.manualId,
				currentVersionNumber,
				viewerReadAt: reading?.completedAt ?? null,
			});
		}
		return { status: "ok" as const, readingStatuses };
	};

const questionPayload = (question: ManualQuestion, canAnswer: boolean) => ({
	manualQuestionId: question.manualQuestionId,
	manualId: question.manualId,
	manualVersionNumber: question.manualVersionNumber,
	stepNumber: question.stepNumber,
	askedByUserId: question.askedByUserId,
	questionText: question.questionText,
	askedAt: question.askedAt,
	answer: question.answer,
	canAnswer,
});

export const createManualQuestionListUseCase =
	(deps: SkillUseCaseDependencies) =>
	async (input: { viewer: User; manualId: string }) => {
		if (!active(input.viewer)) return { status: "forbidden" as const };
		if ((await manualContext(deps, input.viewer, input.manualId)) === null)
			return { status: "notFound" as const };
		const questions =
			(await deps.manualQuestionRepository?.listManualQuestions({
				tenantId: input.viewer.tenantId,
				manualId: input.manualId as never,
			})) ?? [];
		const { roles } = await directoryData(deps, input.viewer.tenantId);
		return {
			status: "ok" as const,
			questions: questions.map((question) =>
				questionPayload(
					question,
					canAnswerManualQuestion({
						viewer: input.viewer,
						roles,
						sharerUserIds: [],
					}),
				),
			),
		};
	};

export const createManualQuestionCreateUseCase =
	(deps: SkillUseCaseDependencies) =>
	async (input: {
		viewer: User;
		manualId: string;
		manualVersionNumber: number;
		stepNumber: number;
		questionText: string;
	}) => {
		if (!active(input.viewer)) return { status: "forbidden" as const };
		const validation = createManualQuestion({
			manualQuestionId: deps.newId() as never,
			manualId: input.manualId as never,
			manualVersionNumber: input.manualVersionNumber,
			stepNumber: input.stepNumber,
			askedByUserId: input.viewer.userId,
			questionText: input.questionText,
			askedAt: deps.now(),
		});
		if (validation.status === "error")
			return { status: "badRequest" as const, reason: validation.reason };
		if ((await manualContext(deps, input.viewer, input.manualId)) === null)
			return { status: "notFound" as const };
		if (
			!(await versions(deps, input.manualId)).some(
				(version) => version.manualVersionNumber === input.manualVersionNumber,
			)
		)
			return { status: "badRequest" as const, reason: "versionMissing" };
		await deps.manualQuestionRepository?.saveManualQuestion({
			tenantId: input.viewer.tenantId,
			question: validation.question,
		});
		return {
			status: "ok" as const,
			manualQuestionId: validation.question.manualQuestionId,
		};
	};

export const createManualQuestionAnswerUseCase =
	(deps: SkillUseCaseDependencies) =>
	async (input: {
		viewer: User;
		manualQuestionId: string;
		answerText: string;
	}) => {
		if (!active(input.viewer)) return { status: "forbidden" as const };
		const question =
			(await deps.manualQuestionRepository?.findManualQuestionById({
				tenantId: input.viewer.tenantId,
				manualQuestionId: input.manualQuestionId as never,
			})) ?? null;
		if (question === null) return { status: "notFound" as const };
		const { roles } = await directoryData(deps, input.viewer.tenantId);
		const isAnswererPermitted = canAnswerManualQuestion({
			viewer: input.viewer,
			roles,
			sharerUserIds: [],
		});
		if (!isAnswererPermitted) return { status: "forbidden" as const };
		const answered = answerManualQuestion(question, {
			answeredByUserId: input.viewer.userId,
			isAnswererPermitted,
			answerText: input.answerText,
			answeredAt: deps.now(),
		});
		if (answered.status === "error")
			return { status: "badRequest" as const, reason: answered.reason };
		await deps.manualQuestionRepository?.saveManualQuestion({
			tenantId: input.viewer.tenantId,
			question: answered.question,
		});
		return { status: "ok" as const };
	};

export const createManualQuestionUnansweredListUseCase =
	(deps: SkillUseCaseDependencies) => async (input: { viewer: User }) => {
		if (!active(input.viewer)) return { status: "forbidden" as const };
		const { roles } = await directoryData(deps, input.viewer.tenantId);
		if (
			!canAnswerManualQuestion({
				viewer: input.viewer,
				roles,
				sharerUserIds: [],
			})
		)
			return { status: "ok" as const, questions: [] };
		const questions =
			(await deps.manualQuestionRepository?.listUnansweredManualQuestions({
				tenantId: input.viewer.tenantId,
			})) ?? [];
		return {
			status: "ok" as const,
			questions: questions.map((question) => questionPayload(question, true)),
		};
	};
