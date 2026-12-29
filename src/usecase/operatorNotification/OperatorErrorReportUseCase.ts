import type { OperatorErrorDigestRepository } from "../../domain/operatorNotification/OperatorErrorDigestRepository";
import type { OperatorErrorKind } from "../../domain/operatorNotification/OperatorErrorKind";
export const reportOperatorError = async (
	deps: {
		digestRepository: OperatorErrorDigestRepository;
		errorNotificationEnabled: boolean;
		logError: (message: string) => void;
	},
	input: { kind: OperatorErrorKind; occurredAt: Date },
): Promise<void> => {
	if (!deps.errorNotificationEnabled) return;
	try {
		await deps.digestRepository.recordOccurrence(input);
	} catch (error) {
		deps.logError(
			`${input.kind} ${error instanceof Error ? error.name : "Error"}`,
		);
	}
};
