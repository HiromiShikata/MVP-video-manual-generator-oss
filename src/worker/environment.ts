import type { D1Database } from "../adapter/d1/D1Database";
import type { D1DatabaseLike } from "../adapter/d1/D1WorkAnalysisRepository";
import type { createR2RecordingSegmentStorage } from "../adapter/storage/R2RecordingSegmentStorage";
import type { UserDirectory } from "../domain/usecase/ports";
import type { User } from "../domain/user/User";
import type { DeleteDueTenantDataDependencies } from "../usecase/tenantContract/deleteDueTenantData";

export type WorkerEnvironment = {
	DB?: D1Database & D1DatabaseLike;
	RECORDINGS?: Parameters<typeof createR2RecordingSegmentStorage>[0];
	OPENAI_API_KEY?: string;
	OPENAI_BASE_URL?: string;
	FEATURE_FLAGS?: string;
	ASSETS?: { fetch(request: Request): Promise<Response> };
	viewerResolver?: (request: Request) => Promise<User | null>;
	userDirectory?: UserDirectory;
	tenantContractDeletionDependencies?: DeleteDueTenantDataDependencies;
};
