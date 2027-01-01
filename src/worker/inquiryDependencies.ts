import type { D1Database } from "../adapter/d1/D1Database";
import {
	D1InquiryManualNameReader,
	D1InquiryRepository,
} from "../adapter/d1/D1InquiryRepository";
import { D1ManualRepository } from "../adapter/d1/D1ManualRepository";
import { D1PositionRepository } from "../adapter/d1/D1PositionRepository";
import { createD1R2ManualDocumentStore } from "../adapter/d1/D1R2ManualDocumentStore";
import { D1RoleRepository } from "../adapter/d1/D1RoleRepository";
import { D1UsageCountRepository } from "../adapter/d1/D1UsageCountRepository";
import { D1UserRepository } from "../adapter/d1/D1UserRepository";
import type { D1DatabaseLike } from "../adapter/d1/D1WorkAnalysisRepository";
import { OpenAiInquiryReplyDraftWriter } from "../adapter/openai/OpenAiInquiryReplyDraftWriter";
import type { InquiryUseCaseDependencies } from "../usecase/inquiry/inquiryPorts";

export type InquiryEnvironment = {
	DB: D1Database & D1DatabaseLike;
	RECORDINGS: unknown;
	OPENAI_API_KEY?: string;
	OPENAI_BASE_URL?: string;
};

export const createInquiryUseCaseDependencies = (
	environment: InquiryEnvironment,
): InquiryUseCaseDependencies => {
	const manualRepository = new D1ManualRepository(environment.DB);
	return {
		inquiryRepository: new D1InquiryRepository(environment.DB),
		userRepository: new D1UserRepository(environment.DB),
		positionRepository: new D1PositionRepository(environment.DB),
		roleRepository: new D1RoleRepository(environment.DB),
		manualRepository,
		manualDocumentStore: createD1R2ManualDocumentStore(
			environment.DB,
			environment.RECORDINGS,
		),
		manualNameReader: new D1InquiryManualNameReader(environment.DB),
		usageCountRepository: new D1UsageCountRepository(environment.DB),
		inquiryReplyDraftWriter: new OpenAiInquiryReplyDraftWriter({
			apiKey: environment.OPENAI_API_KEY ?? "",
			baseUrl: environment.OPENAI_BASE_URL,
		}),
		newId: () => crypto.randomUUID(),
		now: () => new Date().toISOString(),
	};
};
