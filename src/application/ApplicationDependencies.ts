import type { OrganizationRepository } from "../domain/organization/OrganizationRepository";
import type { PositionRepository } from "../domain/position/PositionRepository";
import type { RoleRepository } from "../domain/role/RoleRepository";
import type { SessionRepository } from "../domain/session/SessionRepository";
import type { RequestRateLimiter } from "../domain/shared/RequestRateLimiter";
import type { UtcIso8601 } from "../domain/shared/UtcIso8601";
import type { TenantRepository } from "../domain/tenant/TenantRepository";
import type { UsageCountRepository } from "../domain/usage/UsageCountRepository";
import type { UserRepository } from "../domain/user/UserRepository";
export type ApplicationDependencies = {
	userRepository: UserRepository;
	sessionRepository: SessionRepository;
	usageCountRepository: UsageCountRepository;
	organizationRepository: OrganizationRepository;
	positionRepository: PositionRepository;
	roleRepository: RoleRepository;
	tenantRepository: TenantRepository;
	now: () => UtcIso8601;
	loginAttemptRateLimiters?: {
		byAddressAndEmail: RequestRateLimiter;
		byAddress: RequestRateLimiter;
	};
	featureFlags?: ReadonlySet<string>;
};
