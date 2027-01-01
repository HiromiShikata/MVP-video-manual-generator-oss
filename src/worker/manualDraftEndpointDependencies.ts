import type { D1Database } from "../adapter/d1/D1Database";
import { D1ManualDraftRepository } from "../adapter/d1/D1ManualDraftRepository";
import { D1ManualRepository } from "../adapter/d1/D1ManualRepository";
import { createD1R2ManualDocumentStore } from "../adapter/d1/D1R2ManualDocumentStore";
import { D1UsageCountRepository } from "../adapter/d1/D1UsageCountRepository";
import type { ManualDraftEndpointDependencies } from "../adapter/endpoint/manualDraft/manualDraftEndpoint";
import { OpenAiManualDraftWriter } from "../adapter/openai/OpenAiManualDraftWriter";
import type { UtcIso8601 } from "../domain/shared/UtcIso8601";
import { consumeDailyOperation } from "../domain/usage/consumeDailyOperation";
import type { User } from "../domain/user/User";
import type { ListVisibleWorkNotes } from "../usecase/manual/manualDraftUseCases";
import {
	type ListWorkNotesResult,
	listWorkNotes,
} from "../usecase/workNote/workNoteUseCases";
import { createWorkNoteEndpointDependencies } from "./workNoteEndpointDependencies";

export const createManualDraftEndpointDependencies = (input: {
	database: D1Database;
	viewerResolver: (request: Request) => Promise<User | null>;
	openAiApiKey: string;
	openAiBaseUrl?: string;
	recordingsBucket: unknown;
	featureFlags?: ReadonlySet<string>;
}): ManualDraftEndpointDependencies => {
	const workNote = createWorkNoteEndpointDependencies({
		database: input.database,
		viewerResolver: input.viewerResolver,
		openAiApiKey: input.openAiApiKey,
		openAiBaseUrl: input.openAiBaseUrl,
		featureFlags: input.featureFlags,
	}).workNote;
	const usageCountRepository = new D1UsageCountRepository(input.database);
	const listVisibleWorkNotes: ListVisibleWorkNotes = async (viewer, workId) => {
		const result: ListWorkNotesResult = await listWorkNotes(workNote)(
			viewer,
			workId,
		);
		if (result.status !== "ok") return result;
		return {
			status: "ok",
			workName: result.workNotes[0]?.workName ?? "",
			workNotes: result.workNotes,
		};
	};
	return {
		viewerResolver: input.viewerResolver,
		manualDraft: {
			manualDraftRepository: new D1ManualDraftRepository(
				input.database,
				createD1R2ManualDocumentStore(input.database, input.recordingsBucket),
			),
			manualRepository: new D1ManualRepository(input.database),
			manualDraftWriter: new OpenAiManualDraftWriter({
				apiKey: input.openAiApiKey,
				fetch: (url, init) => fetch(url, init),
				baseUrl: input.openAiBaseUrl,
			}),
			listVisibleWorkNotes,
			consumeDailyOperation: (operation) =>
				consumeDailyOperation({ usageCountRepository, ...operation }),
			newId: () => crypto.randomUUID(),
			now: () => new Date().toISOString() as UtcIso8601,
		},
	};
};
