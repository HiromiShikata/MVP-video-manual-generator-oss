import {
	type SkillApiFetcher,
	userSkillsPath,
} from "../../../skill-map/adapter/repository/skillApiClient";
import {
	type SkillJsonResourceState,
	useSkillJsonResource,
} from "../../../skill-map/adapter/repository/useSkillJsonResource";
import type { UserSkillsResponse } from "../../../skill-map/domain/skillMapPayload";

export type UserSkillsState = SkillJsonResourceState<UserSkillsResponse>;

export const useUserSkills = (
	userId: string,
	fetcher?: SkillApiFetcher,
): UserSkillsState =>
	useSkillJsonResource<UserSkillsResponse>(userSkillsPath(userId), fetcher);
