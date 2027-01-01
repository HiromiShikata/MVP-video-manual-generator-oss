import type { D1Database } from "../adapter/d1/D1Database";
import { D1UsageCountRepository } from "../adapter/d1/D1UsageCountRepository";
import { D1UserDirectory } from "../adapter/d1/D1UserDirectory";
import { D1WorkListRepository } from "../adapter/d1/D1WorkListRepository";
import { D1WorkManualLinkReader } from "../adapter/d1/D1WorkManualLinkReader";
import {
	D1UserRegisteredWorkRepository,
	D1WorkNoteRepository,
} from "../adapter/d1/D1WorkNoteRepository";
import type { WorkNoteEndpointDependencies } from "../adapter/endpoint/workNote/workNoteEndpoint";
import type { FetchFunction } from "../adapter/openai/OpenAiRecordingSegmentTranscriber";
import { OpenAiWorkNoteTranscriber } from "../adapter/openai/OpenAiWorkNoteTranscriber";
import { createD1RecordingRepository } from "../adapter/repository/D1RecordingRepository";
import type { UtcIso8601 } from "../domain/shared/UtcIso8601";
import { consumeDailyOperation } from "../domain/usage/consumeDailyOperation";
import type { User } from "../domain/user/User";
import type { UserRegisteredWorkWriter } from "../usecase/workNote/workNotePorts";

export const createWorkNoteEndpointDependencies = (input: {
	database: D1Database;
	viewerResolver: (request: Request) => Promise<User | null>;
	userDirectory?: WorkNoteEndpointDependencies["workNote"]["userDirectory"];
	openAiApiKey: string;
	openAiBaseUrl?: string;
	featureFlags?: ReadonlySet<string>;
}): WorkNoteEndpointDependencies => {
	const userRegisteredWorkRepository = new D1UserRegisteredWorkRepository(
		input.database,
	);
	const userRegisteredWorkWriter: UserRegisteredWorkWriter =
		userRegisteredWorkRepository;
	const usageCountRepository = new D1UsageCountRepository(input.database);
	const fetchFunction: FetchFunction = (url, init) => fetch(url, init);
	const userDirectory =
		input.userDirectory ?? new D1UserDirectory(input.database);
	const recordingRepository = createD1RecordingRepository(input.database);
	const now = () => new Date().toISOString() as UtcIso8601;
	return {
		viewerResolver: input.viewerResolver,
		workNote: {
			workNoteRepository: new D1WorkNoteRepository(input.database),
			workManualLinkReader: new D1WorkManualLinkReader(input.database),
			userRegisteredWorkRepository,
			userRegisteredWorkWriter,
			workListRepository: new D1WorkListRepository(input.database),
			recordingRepository,
			userDirectory,
			featureFlags: input.featureFlags,
			newId: () => crypto.randomUUID(),
			now,
		},
		transcription: {
			userDirectory,
			transcriber: new OpenAiWorkNoteTranscriber({
				apiKey: input.openAiApiKey,
				apiBaseUrl: input.openAiBaseUrl,
				fetchFunction,
			}),
			consumeDailyOperation: (operation) =>
				consumeDailyOperation({ usageCountRepository, ...operation }),
			now,
		},
	};
};
