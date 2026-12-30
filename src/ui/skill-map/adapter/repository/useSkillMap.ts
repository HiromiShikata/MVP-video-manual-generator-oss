import type { SkillMapResponse } from "../../domain/skillMapPayload";
import type { SkillApiFetcher } from "./skillApiClient";
import { skillListPath } from "./skillApiClient";
import {
	type SkillJsonResourceState,
	useSkillJsonResource,
} from "./useSkillJsonResource";

export type SkillMapState = SkillJsonResourceState<SkillMapResponse>;

export const useSkillMap = (
	organizationId: string | null,
	fetcher?: SkillApiFetcher,
): SkillMapState =>
	useSkillJsonResource<SkillMapResponse>(
		skillListPath(organizationId),
		fetcher,
	);
