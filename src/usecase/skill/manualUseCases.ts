import { canAnswerManualQuestion } from "../../domain/permission/skillProficiencyPermission";
import { parseManualId, parseManualQuestionId } from "../../domain/shared/ids";
import type { ManualQuestion } from "../../domain/skill/ManualQuestion";
import {
	answerManualQuestion,
	createManualQuestion,
} from "../../domain/skill/ManualQuestion";
import { createManualReading } from "../../domain/skill/ManualReading";
import type { User } from "../../domain/user/User";
import type { SkillManualLister } from "./skillPorts";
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
	const typedManualId = parseManualId(manualId);
	if (typedManualId === null) return null;
	const manual =
		(await deps.manualLookup?.findManualById({
			manualId: typedManualId,
		})) ?? null;
	const tenantId =
		(await deps.manualLookup?.findManualTenantId({
			manualId: typedManualId,
		})) ?? null;
	return manual === null || tenantId !== viewer.tenantId
		? null
		: { manual: { ...manual, manualId: typedManualId }, tenantId };
};

const versions = async (deps: SkillUseCaseDependencies, manualId: string) =>
	(async () => {
		const typedManualId = parseManualId(manualId);
		return typedManualId === null
			? []
			: ((await deps.manualRepository?.listManualVersionsByManualId({
					manualId: typedManualId,
				})) ?? []);
	})();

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
			manualId: context.manual.manualId,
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
		const context = await manualContext(deps, input.viewer, input.manualId);
		if (context === null) return { status: "notFound" as const };
		const manualVersions = await versions(deps, input.manualId);
		if (manualVersions.length === 0) return { status: "notFound" as const };
		const currentVersionNumber = Math.max(
			...manualVersions.map((version) => version.manualVersionNumber),
		);
		const readings =
			(await deps.manualReadingRepository?.listManualReadings({
				tenantId: input.viewer.tenantId,
				manualId: context.manual.manualId,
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
		const manualLister = deps.manualLookup as SkillManualLister | undefined;
		const manuals = manualLister
			? await manualLister.listManualsByTenantId({
					tenantId: input.viewer.tenantId,
				})
			: [];
		const readingStatuses = [];
		for (const manual of manuals) {
			const manualId = parseManualId(manual.manualId);
			if (manualId === null) continue;
			const manualVersions = await versions(deps, manual.manualId);
			if (manualVersions.length === 0) continue;
			const currentVersionNumber = Math.max(
				...manualVersions.map((version) => version.manualVersionNumber),
			);
			const readings =
				(await deps.manualReadingRepository?.listManualReadings({
					tenantId: input.viewer.tenantId,
					manualId,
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
	stepTitle: null,
	askedByUserId: question.askedByUserId,
	questionText: question.questionText,
	askedAt: question.askedAt,
	answer: question.answer,
	canAnswer,
});

const manualQuestionPayload = async (
	deps: SkillUseCaseDependencies,
	question: ManualQuestion,
	canAnswer: boolean,
	users: User[],
	manualName: string,
) => {
	return {
		...questionPayload(question, canAnswer),
		manualName: manualName || question.manualId,
		askedByUserName:
			users.find((user) => user.userId === question.askedByUserId)
				?.displayName ?? question.askedByUserId,
		answer:
			question.answer === null
				? null
				: {
						answerText: question.answer.answerText,
						answeredByUserName:
							users.find(
								(user) => user.userId === question.answer?.answeredByUserId,
							)?.displayName ?? question.answer.answeredByUserId,
						answeredAt: question.answer.answeredAt,
					},
	};
};

const manualSharerUserIds = async (
	deps: SkillUseCaseDependencies,
	tenantId: User["tenantId"],
	manualId: ManualQuestion["manualId"],
) => {
	if (
		!deps.skillSharingRequestRepository?.listSkillSharingRequestsByTenant ||
		!deps.manualLookup ||
		!deps.skillRepository.listSkillWorksByTenant
	)
		throw new Error("Manual question batch repositories are required");
	const requests =
		await deps.skillSharingRequestRepository.listSkillSharingRequestsByTenant({
			tenantId,
		});
	const manual = await deps.manualLookup.findManualById({ manualId });
	if (manual === null) return [];
	const allWorks = await deps.skillRepository.listSkillWorksByTenant({
		tenantId,
	});
	return requests
		.filter(
			(request) =>
				request.requestStatus === "answered" &&
				allWorks.some(
					(work) =>
						work.skillId === request.skillId &&
						work.linkStatus === "linked" &&
						work.workId === manual.workId,
				),
		)
		.map((request) => request.recipientUserId);
};

export const createManualQuestionListUseCase =
	(deps: SkillUseCaseDependencies) =>
	async (input: { viewer: User; manualId: string }) => {
		if (!active(input.viewer)) return { status: "forbidden" as const };
		const context = await manualContext(deps, input.viewer, input.manualId);
		if (context === null) return { status: "notFound" as const };
		const questions =
			(await deps.manualQuestionRepository?.listManualQuestions({
				tenantId: input.viewer.tenantId,
				manualId: context.manual.manualId,
			})) ?? [];
		const { roles } = await directoryData(deps, input.viewer.tenantId);
		const { users } = await directoryData(deps, input.viewer.tenantId);
		const sharerUserIds = await manualSharerUserIds(
			deps,
			input.viewer.tenantId,
			context.manual.manualId,
		);
		const manualName =
			(
				await deps.workLookup?.listWorksByTenantId({
					tenantId: input.viewer.tenantId,
				})
			)?.find((work) => work.workId === context.manual.workId)?.workName ??
			context.manual.manualId;
		return {
			status: "ok" as const,
			questions: await Promise.all(
				questions.map(async (question) =>
					manualQuestionPayload(
						deps,
						question,
						canAnswerManualQuestion({
							viewer: input.viewer,
							roles,
							sharerUserIds,
						}),
						users,
						manualName,
					),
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
		const manualId = parseManualId(input.manualId);
		const manualQuestionId = parseManualQuestionId(deps.newId());
		if (manualId === null || manualQuestionId === null)
			return { status: "badRequest" as const, reason: "invalidId" };
		const validation = createManualQuestion({
			manualQuestionId,
			manualId,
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
		const manualQuestionId = parseManualQuestionId(input.manualQuestionId);
		if (manualQuestionId === null) return { status: "notFound" as const };
		const question =
			(await deps.manualQuestionRepository?.findManualQuestionById({
				tenantId: input.viewer.tenantId,
				manualQuestionId,
			})) ?? null;
		if (question === null) return { status: "notFound" as const };
		const { roles } = await directoryData(deps, input.viewer.tenantId);
		const sharerUserIds = await manualSharerUserIds(
			deps,
			input.viewer.tenantId,
			question.manualId,
		);
		const isAnswererPermitted = canAnswerManualQuestion({
			viewer: input.viewer,
			roles,
			sharerUserIds,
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
		const { roles, users } = await directoryData(deps, input.viewer.tenantId);
		const questions =
			(await deps.manualQuestionRepository?.listUnansweredManualQuestions({
				tenantId: input.viewer.tenantId,
			})) ?? [];
		if (!deps.manualLookup?.listManualsByTenantId)
			throw new Error("Manual lookup batch reader is required");
		const manuals = await deps.manualLookup.listManualsByTenantId({
			tenantId: input.viewer.tenantId,
		});
		const workNames = deps.workLookup
			? await deps.workLookup.listWorksByTenantId({
					tenantId: input.viewer.tenantId,
				})
			: [];
		const manualNames = new Map(
			manuals.map((manual) => [
				manual.manualId,
				workNames.find((work) => work.workId === manual.workId)?.workName ??
					manual.manualId,
			]),
		);
		const answerable = [];
		for (const question of questions) {
			const sharerUserIds = await manualSharerUserIds(
				deps,
				input.viewer.tenantId,
				question.manualId,
			);
			if (
				!canAnswerManualQuestion({ viewer: input.viewer, roles, sharerUserIds })
			)
				continue;
			const manualName =
				manualNames.get(question.manualId) ?? question.manualId;
			answerable.push(
				await manualQuestionPayload(deps, question, true, users, manualName),
			);
		}
		return { status: "ok" as const, questions: answerable };
	};
