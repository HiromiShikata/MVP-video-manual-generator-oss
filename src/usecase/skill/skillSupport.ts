import type { ManualUsageRepository } from "../../domain/manual/ManualUsageRepository";
import type { OrganizationRepository } from "../../domain/organization/OrganizationRepository";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { ManualQuestionRepository } from "../../domain/skill/ManualQuestionRepository";
import type { ManualReadingRepository } from "../../domain/skill/ManualReadingRepository";
import type { SkillAssessmentRepository } from "../../domain/skill/SkillAssessmentRepository";
import type { SkillRepository } from "../../domain/skill/SkillRepository";
import type { SkillSharingRequestRepository } from "../../domain/skill/SkillSharingRequestRepository";
import type { SkillWorkOccurrenceRepository } from "../../domain/skill/SkillWorkOccurrenceRepository";
import type { UserDirectory } from "../../domain/usecase/ports";
import type { User } from "../../domain/user/User";
import type {
	ManualDocumentStore,
	ManualLookup,
	ManualRepository,
} from "../manual/manualPorts";
import type { SkillWorkLookup } from "./skillPorts";

export type SkillUseCaseDependencies = {
	skillRepository: SkillRepository;
	skillAssessmentRepository?: SkillAssessmentRepository;
	skillSharingRequestRepository?: SkillSharingRequestRepository;
	skillWorkOccurrenceRepository?: SkillWorkOccurrenceRepository;
	manualRepository?: ManualRepository;
	manualLookup?: ManualLookup;
	manualQuestionRepository?: ManualQuestionRepository;
	manualReadingRepository?: ManualReadingRepository;
	manualUsageRepository?: ManualUsageRepository;
	manualDocumentStore?: ManualDocumentStore;
	organizationRepository?: OrganizationRepository;
	userDirectory?: UserDirectory;
	workLookup?: SkillWorkLookup;
	now: () => UtcIso8601;
	newId: () => string;
};

export const active = (viewer: User): boolean =>
	viewer.accountStatus === "active";

export const directoryData = async (
	deps: SkillUseCaseDependencies,
	tenantId: User["tenantId"],
) => {
	const directory = deps.userDirectory;
	return {
		users: directory ? await directory.listUsersByTenantId(tenantId) : [],
		positions: directory
			? await directory.listPositionsByTenantId(tenantId)
			: [],
		roles: directory ? await directory.listRolesByTenantId(tenantId) : [],
	};
};

export const targetUser = async (
	deps: SkillUseCaseDependencies,
	viewer: User,
	userId: User["userId"],
) => {
	if (viewer.userId === userId) return viewer;
	return (await deps.userDirectory?.findUserById(userId)) ?? null;
};
