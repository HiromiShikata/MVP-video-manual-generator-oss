import {
	type SkillApiFetcher,
	skillDetailPath,
} from "../../../skill-map/adapter/repository/skillApiClient";
import {
	type SkillJsonResourceState,
	useSkillJsonResource,
} from "../../../skill-map/adapter/repository/useSkillJsonResource";
import type { SkillDetailResponse } from "../../../skill-map/domain/skillMapPayload";

export type SkillDetailState = SkillJsonResourceState<SkillDetailResponse>;

export const useSkillDetail = (
	skillId: string,
	fetcher?: SkillApiFetcher,
): SkillDetailState =>
	useSkillJsonResource<SkillDetailResponse>(skillDetailPath(skillId), fetcher);
