import { canAnswerManualQuestion } from "../../domain/permission/skillProficiencyPermission";
import { parseManualId, parseManualQuestionId } from "../../domain/shared/ids";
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
		if (
			deps.manualLookup?.listManualsByTenantId === undefined ||
			deps.manualRepository?.listManualVersionsByTenantId === undefined ||
			deps.manualReadingRepository?.listManualReadingsByTenant === undefined
		)
			throw new Error("Manual reading batch repositories are required");
		const manuals = await deps.manualLookup.listManualsByTenantId({
			tenantId: input.viewer.tenantId,
		});
		const [manualVersions, readings] = await Promise.all([
			deps.manualRepository.listManualVersionsByTenantId({
				tenantId: input.viewer.tenantId,
			}),
			deps.manualReadingRepository.listManualReadingsByTenant({
				tenantId: input.viewer.tenantId,
			}),
		]);
		const readingStatuses = [];
		for (const manual of manuals) {
			const manualId = parseManualId(manual.manualId);
			if (manualId === null) continue;
			const versionsForManual = manualVersions.filter(
				(version) => version.manualId === manual.manualId,
			);
			if (versionsForManual.length === 0) continue;
			const currentVersionNumber = Math.max(
				...versionsForManual.map((version) => version.manualVersionNumber),
			);
			const reading = readings.find(
				(item) =>
					item.manualId === manualId &&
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

const questionPayload = (
	question: ManualQuestion,
	canAnswer: boolean,
	stepTitle: string | null,
) => ({
	manualQuestionId: question.manualQuestionId,
	manualId: question.manualId,
	manualVersionNumber: question.manualVersionNumber,
	stepNumber: question.stepNumber,
	stepTitle,
	askedByUserId: question.askedByUserId,
	questionText: question.questionText,
	askedAt: question.askedAt,
	answer: question.answer,
	canAnswer,
});

const manualQuestionPayload = async (
	question: ManualQuestion,
	canAnswer: boolean,
	users: User[],
	manualName: string,
	stepTitle: string | null,
) => {
	return {
		...questionPayload(question, canAnswer, stepTitle),
		manualName: manualName,
		askedByUserName: (() => {
			const user = users.find(
				(candidate) => candidate.userId === question.askedByUserId,
			);
			if (user === undefined)
				throw new Error("Referenced question user is missing");
			return user.displayName;
		})(),
		answer:
			question.answer === null
				? null
				: {
						answerText: question.answer.answerText,
						answeredByUserName: (() => {
							const user = users.find(
								(candidate) =>
									candidate.userId === question.answer?.answeredByUserId,
							);
							if (user === undefined)
								throw new Error("Referenced answer user is missing");
							return user.displayName;
						})(),
						answeredAt: question.answer.answeredAt,
					},
	};
};

const manualQuestionStepTitles = async (
	deps: SkillUseCaseDependencies,
	questions: ManualQuestion[],
) => {
	if (questions.length === 0) return new Map<string, string | null>();
	if (deps.manualDocumentStore === undefined)
		throw new Error("Manual document store is required");
	const documents = new Map<
		string,
		Awaited<
			ReturnType<
				NonNullable<
					SkillUseCaseDependencies["manualDocumentStore"]
				>["findManualDocument"]
			>
		>
	>();
	for (const question of questions) {
		const key = `${question.manualId}:${question.manualVersionNumber}`;
		if (!documents.has(key))
			documents.set(
				key,
				await deps.manualDocumentStore.findManualDocument({
					manualId: question.manualId,
					manualVersionNumber: question.manualVersionNumber,
				}),
			);
	}
	return new Map(
		questions.map((question) => {
			const document = documents.get(
				`${question.manualId}:${question.manualVersionNumber}`,
			);
			return [
				question.manualQuestionId,
				document?.steps.find((step) => step.stepNumber === question.stepNumber)
					?.instruction ?? null,
			] as const;
		}),
	);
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

const manualSharerUserIdsFromBatch = ({
	manualId,
	manuals,
	works,
	requests,
}: {
	manualId: string;
	manuals: Awaited<
		ReturnType<
			NonNullable<
				NonNullable<
					SkillUseCaseDependencies["manualLookup"]
				>["listManualsByTenantId"]
			>
		>
	>;
	works: Awaited<
		ReturnType<
			NonNullable<
				SkillUseCaseDependencies["skillRepository"]["listSkillWorksByTenant"]
			>
		>
	>;
	requests: Awaited<
		ReturnType<
			NonNullable<
				NonNullable<
					SkillUseCaseDependencies["skillSharingRequestRepository"]
				>["listSkillSharingRequestsByTenant"]
			>
		>
	>;
}) => {
	const manual = manuals.find((candidate) => candidate.manualId === manualId);
	if (manual === undefined) return [];
	const skillIds = new Set(
		works
			.filter(
				(work) => work.workId === manual.workId && work.linkStatus === "linked",
			)
			.map((work) => work.skillId),
	);
	return requests
		.filter(
			(request) =>
				request.requestStatus === "answered" && skillIds.has(request.skillId),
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
		const stepTitles = await manualQuestionStepTitles(deps, questions);
		const sharerUserIds = await manualSharerUserIds(
			deps,
			input.viewer.tenantId,
			context.manual.manualId,
		);
		const manualName = (
			await deps.workLookup?.listWorksByTenantId({
				tenantId: input.viewer.tenantId,
			})
		)?.find((work) => work.workId === context.manual.workId)?.workName;
		if (manualName === undefined)
			throw new Error("Referenced manual work is missing");
		return {
			status: "ok" as const,
			questions: await Promise.all(
				questions.map(async (question) =>
					manualQuestionPayload(
						question,
						canAnswerManualQuestion({
							viewer: input.viewer,
							roles,
							sharerUserIds,
						}),
						users,
						manualName,
						stepTitles.get(question.manualQuestionId) ?? null,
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
		if (
			deps.skillSharingRequestRepository?.listSkillSharingRequestsByTenant ===
				undefined ||
			deps.skillRepository.listSkillWorksByTenant === undefined
		)
			throw new Error("Manual question batch repositories are required");
		const [allWorks, allSharingRequests] = await Promise.all([
			deps.skillRepository.listSkillWorksByTenant({
				tenantId: input.viewer.tenantId,
			}),
			deps.skillSharingRequestRepository.listSkillSharingRequestsByTenant({
				tenantId: input.viewer.tenantId,
			}),
		]);
		if (deps.workLookup === undefined && manuals.length > 0)
			throw new Error("Work lookup is required");
		const workNames =
			deps.workLookup === undefined
				? []
				: await deps.workLookup.listWorksByTenantId({
						tenantId: input.viewer.tenantId,
					});
		const manualNames = new Map(
			manuals.map((manual) => {
				const work = workNames.find(
					(candidate) => candidate.workId === manual.workId,
				);
				if (work === undefined)
					throw new Error("Referenced manual work is missing");
				return [manual.manualId, work.workName] as const;
			}),
		);
		const answerable = [];
		const stepTitles = await manualQuestionStepTitles(deps, questions);
		for (const question of questions) {
			const sharerUserIds = manualSharerUserIdsFromBatch({
				manualId: question.manualId,
				manuals,
				works: allWorks,
				requests: allSharingRequests,
			});
			if (
				!canAnswerManualQuestion({ viewer: input.viewer, roles, sharerUserIds })
			)
				continue;
			const manualName = manualNames.get(question.manualId);
			if (manualName === undefined)
				throw new Error("Referenced manual is missing");
			answerable.push(
				await manualQuestionPayload(
					question,
					true,
					users,
					manualName,
					stepTitles.get(question.manualQuestionId) ?? null,
				),
			);
		}
		return { status: "ok" as const, questions: answerable };
	};
