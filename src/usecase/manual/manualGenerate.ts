import type { Manual } from "../../domain/manual/Manual";
import {
	type ManualVersion,
	appendManualVersion,
} from "../../domain/manual/ManualVersion";
import {
	type ManualDocumentErrorReason,
	createManualDocument,
} from "../../domain/manual/createManualDocument";
import type { ManualId, UserId } from "../../domain/shared/ids";
import type { ConsumeDailyOperation } from "./manualPorts";
import type {
	ManualClock,
	ManualDocumentStore,
	ManualIdGenerator,
	ManualRepository,
	ManualSource,
	ManualSourceReader,
	ManualStepDraft,
	ManualStepWriter,
} from "./manualPorts";

export type ManualGenerateInput = {
	workId: string;
	requestedByUserId: UserId;
	countRegeneration?: boolean;
	feedbackManualVersionNumber?: number;
	createOnly?: boolean;
};

export type ManualGenerateResult =
	| { status: "ok"; manualId: ManualId; manualVersionNumber: number }
	| { status: "skipped"; reason: "manualExists" }
	| {
			status: "error";
			reason:
				| "noSourceMessages"
				| "noOccurrences"
				| "dailyLimitReached"
				| "stepOutsideOccurrence"
				| "unexpectedError"
				| `document_${ManualDocumentErrorReason}`;
	  };

export type ManualGenerateDependencies = {
	sourceReader: ManualSourceReader;
	stepWriter: ManualStepWriter;
	manualRepository: ManualRepository;
	documentStore: ManualDocumentStore;
	consumeDailyOperation: ConsumeDailyOperation;
	manualIdGenerator: ManualIdGenerator;
	clock: ManualClock;
};

const versionWriteAttempts = 3;

const isStepInsideOccurrences = (
	step: ManualStepDraft["steps"][number],
	source: ManualSource,
): boolean =>
	source.occurrences.some(
		(occurrence) =>
			occurrence.recordingId === step.sceneRecordingId &&
			step.sceneRecordingOffsetSeconds >= occurrence.startOffsetSeconds &&
			step.sceneRecordingOffsetSeconds <= occurrence.endOffsetSeconds,
	);

export const manualGenerate =
	(dependencies: ManualGenerateDependencies) =>
	async (input: ManualGenerateInput): Promise<ManualGenerateResult> => {
		const source = await dependencies.sourceReader.readManualSource({
			workId: input.workId,
		});
		if (source.messages.length === 0) {
			return { status: "error", reason: "noSourceMessages" };
		}
		if (source.occurrences.length === 0) {
			return { status: "error", reason: "noOccurrences" };
		}

		const occurredAt = dependencies.clock.now();
		const existingManual =
			await dependencies.manualRepository.findManualByWorkId({
				workId: input.workId,
			});
		if (existingManual && input.createOnly === true) {
			return { status: "skipped", reason: "manualExists" };
		}
		if (existingManual && input.countRegeneration !== false) {
			const consumed = await dependencies.consumeDailyOperation({
				userId: input.requestedByUserId,
				operation: "regenerateManual",
				occurredAt,
			});
			if (consumed.status === "limitReached") {
				return { status: "error", reason: "dailyLimitReached" };
			}
		}

		const manual: Manual = existingManual ?? {
			manualId: dependencies.manualIdGenerator.generateManualId(),
			workId: input.workId,
			voiceReuseAllowed: false,
		};
		let manualId = manual.manualId as ManualId;
		let initialVersions = existingManual
			? await dependencies.manualRepository.listManualVersionsByManualId({
					manualId,
				})
			: [];

		let feedbackTexts: string[] = [];
		if (existingManual && input.feedbackManualVersionNumber !== undefined) {
			const feedbackVersionNumber = input.feedbackManualVersionNumber;
			const feedbacksByVersion = await Promise.all(
				initialVersions
					.filter(
						(version) => version.manualVersionNumber <= feedbackVersionNumber,
					)
					.sort((a, b) => a.manualVersionNumber - b.manualVersionNumber)
					.map((version) =>
						dependencies.manualRepository.listManualFeedbacksByVersion({
							manualId,
							manualVersionNumber: version.manualVersionNumber,
						}),
					),
			);
			feedbackTexts = feedbacksByVersion
				.flat()
				.map((feedback) => feedback.feedbackText);
		}
		let draft = await dependencies.stepWriter.writeManualStepDraft({
			...source,
			feedbackTexts,
		});
		if (draft.steps.some((step) => !isStepInsideOccurrences(step, source))) {
			const rejectedSteps = draft.steps.filter(
				(step) => !isStepInsideOccurrences(step, source),
			);
			draft = await dependencies.stepWriter.writeManualStepDraft({
				...source,
				feedbackTexts,
				rejectedSteps,
			});
			if (draft.steps.some((step) => !isStepInsideOccurrences(step, source)))
				return { status: "error", reason: "stepOutsideOccurrence" };
		}

		const initialDocument = createManualDocument({
			manualId,
			manualVersionNumber: appendManualVersion(
				initialVersions,
				manualId,
				occurredAt,
			).manualVersionNumber,
			...draft,
		});
		if (initialDocument.status === "error") {
			return {
				status: "error",
				reason: `document_${initialDocument.reason}`,
			};
		}

		if (!existingManual) {
			try {
				await dependencies.manualRepository.saveManual(manual);
			} catch (error) {
				const createdByAnotherRun =
					await dependencies.manualRepository.findManualByWorkId({
						workId: input.workId,
					});
				if (createdByAnotherRun && input.createOnly === true)
					return { status: "skipped", reason: "manualExists" };
				if (createdByAnotherRun) {
					manualId = createdByAnotherRun.manualId as ManualId;
					initialVersions =
						await dependencies.manualRepository.listManualVersionsByManualId({
							manualId,
						});
				}
				if (!createdByAnotherRun) throw error;
			}
		}

		let versionNumbers = initialVersions;
		let version: ManualVersion | null = null;
		let document: ReturnType<typeof createManualDocument> | null = null;
		for (let attempt = 1; version === null; attempt += 1) {
			const nextVersion = appendManualVersion(
				versionNumbers,
				manualId,
				occurredAt,
			);
			const nextDocument = createManualDocument({
				manualId,
				manualVersionNumber: nextVersion.manualVersionNumber,
				...draft,
			});
			if (nextDocument.status === "error") {
				return {
					status: "error",
					reason: `document_${nextDocument.reason}`,
				};
			}
			try {
				await dependencies.manualRepository.saveManualVersion({
					...nextVersion,
					artifactKinds: ["document"],
				});
				version = nextVersion;
				document = nextDocument;
			} catch (error) {
				if (attempt >= versionWriteAttempts) throw error;
				versionNumbers =
					await dependencies.manualRepository.listManualVersionsByManualId({
						manualId,
					});
			}
		}
		if (document === null || document.status !== "ok")
			throw new Error("manual document was not created");

		await dependencies.documentStore.saveManualDocument({
			manualId,
			manualVersionNumber: version.manualVersionNumber,
			document: document.document,
		});

		return {
			status: "ok",
			manualId,
			manualVersionNumber: version.manualVersionNumber,
		};
	};
