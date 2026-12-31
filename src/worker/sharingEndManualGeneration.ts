import type { UserId } from "../domain/shared/ids";
import type { UtcIso8601 } from "../domain/shared/UtcIso8601";
import type { WorkerEnvironment } from "./environment";
import { createManualGenerationRunner } from "./manualEndpointDependencies";

export const createSharingEndManualGeneration = (
	environment: WorkerEnvironment,
	stepScenesEnabled: boolean = false,
):
	| ((input: { workId: string; requestedByUserId: UserId }) => Promise<unknown>)
	| undefined => {
	if (environment.DB === undefined || environment.RECORDINGS === undefined)
		return undefined;
	const runManualGeneration = createManualGenerationRunner({
		database: environment.DB,
		recordingsBucket: environment.RECORDINGS,
		openAiApiKey: environment.OPENAI_API_KEY,
		now: () => new Date().toISOString() as UtcIso8601,
		stepScenesEnabled,
	});
	return (input) =>
		runManualGeneration({
			...input,
			trigger: "sharingEnd",
			countRegeneration: false,
			createOnly: true,
		});
};
