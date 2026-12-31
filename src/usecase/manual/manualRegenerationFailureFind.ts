import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type {
	ManualGenerationFailureLookup,
	ManualGenerationFailureRepository,
} from "./manualPorts";

export const manualRegenerationFailureFind =
	(deps: { failureRepository: ManualGenerationFailureRepository }) =>
	async (input: {
		workId: string;
		versionCreatedAts: UtcIso8601[];
		feedbackSubmittedAts: UtcIso8601[];
	}): Promise<UtcIso8601 | null> => {
		const failureOccurredAt =
			await (deps.failureRepository as ManualGenerationFailureLookup).findLatestManualGenerationFailureOccurredAt({
				workId: input.workId,
				trigger: "feedback",
			});
		if (failureOccurredAt === null) return null;
		if (
			input.versionCreatedAts.some(
				(createdAt) => failureOccurredAt <= createdAt,
			)
		)
			return null;
		if (
			input.feedbackSubmittedAts.some(
				(submittedAt) => failureOccurredAt < submittedAt,
			)
		)
			return null;
		return failureOccurredAt;
	};
