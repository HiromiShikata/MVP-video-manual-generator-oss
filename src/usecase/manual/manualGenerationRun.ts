import type {
	ManualGenerateInput,
	ManualGenerateResult,
} from "./manualGenerate";
import type {
	ManualClock,
	ManualGenerationFailureRepository,
	ManualGenerationTrigger,
} from "./manualPorts";

export type ManualGenerationRunInput = ManualGenerateInput & {
	trigger: ManualGenerationTrigger;
};

export type ManualGenerationRunDependencies = {
	generate: (input: ManualGenerateInput) => Promise<ManualGenerateResult>;
	failureRepository: ManualGenerationFailureRepository;
	failureIdGenerator: () => string;
	clock: ManualClock;
	logError: (message: string) => void;
};

export const manualGenerationRun =
	(deps: ManualGenerationRunDependencies) =>
	async (input: ManualGenerationRunInput): Promise<ManualGenerateResult> => {
		const { trigger, ...generateInput } = input;
		let result: ManualGenerateResult;
		let thrownErrorMessage: string | null = null;
		try {
			result = await deps.generate(generateInput);
		} catch (error) {
			thrownErrorMessage =
				error instanceof Error ? error.message : String(error);
			result = { status: "error", reason: "unexpectedError" };
		}
		if (result.status === "error") {
			deps.logError(
				`Manual generation failed for work ${input.workId} (${trigger}): ${result.reason}${
					thrownErrorMessage === null ? "" : ` (${thrownErrorMessage})`
				}`,
			);
			await deps.failureRepository.saveManualGenerationFailure({
				failureId: deps.failureIdGenerator(),
				workId: input.workId,
				trigger,
				reason: result.reason,
				occurredAt: deps.clock.now(),
			});
		}
		return result;
	};
