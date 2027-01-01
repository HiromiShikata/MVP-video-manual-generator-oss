import type { OrganizationId, SkillId, TenantId } from "../shared/ids";
import { normalizeNameForMatch } from "./normalizeNameForMatch";

export interface SkillOrganization {
	skillId: SkillId;
	organizationId: OrganizationId;
	tenantId: TenantId;
}

export type SkillOrganizationIdsValidation =
	| { status: "ok"; organizationIds: OrganizationId[] }
	| {
			status: "error";
			reason:
				| "emptyOrganizationIds"
				| "blankOrganizationId"
				| "duplicateOrganizationId";
	  };

export const validateSkillOrganizationIds = (
	organizationIds: readonly OrganizationId[],
): SkillOrganizationIdsValidation => {
	if (organizationIds.length === 0)
		return { status: "error", reason: "emptyOrganizationIds" };
	if (organizationIds.some((organizationId) => organizationId.trim() === ""))
		return { status: "error", reason: "blankOrganizationId" };
	if (new Set(organizationIds).size !== organizationIds.length)
		return { status: "error", reason: "duplicateOrganizationId" };
	return { status: "ok", organizationIds: [...organizationIds] };
};

export const isSameSkillName = (left: string, right: string): boolean =>
	normalizeNameForMatch(left) === normalizeNameForMatch(right);

export const unionSkillOrganizationIds = (
	current: readonly OrganizationId[],
	added: readonly OrganizationId[],
): OrganizationId[] => [...new Set([...current, ...added])];

export const listSkillIdsOfOrganizations = (
	links: readonly SkillOrganization[],
	organizationIds: readonly OrganizationId[],
): SkillId[] => {
	const targetOrganizationIds = new Set(organizationIds);
	return [
		...new Set(
			links
				.filter((link) => targetOrganizationIds.has(link.organizationId))
				.map((link) => link.skillId),
		),
	];
};

export type SkillOrganizationReplaceResult =
	| { status: "ok"; organizationIds: OrganizationId[] }
	| {
			status: "error";
			reason:
				| "emptyOrganizationIds"
				| "blankOrganizationId"
				| "duplicateOrganizationId"
				| "outsideViewableOrganization";
	  };

export const replaceSkillOrganizationIdsWithinViewableRange = (input: {
	currentOrganizationIds: readonly OrganizationId[];
	requestedOrganizationIds: readonly OrganizationId[];
	viewableOrganizationIds: ReadonlySet<OrganizationId>;
}): SkillOrganizationReplaceResult => {
	const validation = validateSkillOrganizationIds(
		input.requestedOrganizationIds,
	);
	if (validation.status === "error") return validation;
	if (
		validation.organizationIds.some(
			(organizationId) => !input.viewableOrganizationIds.has(organizationId),
		)
	)
		return { status: "error", reason: "outsideViewableOrganization" };
	const linksOutsideViewableRange = input.currentOrganizationIds.filter(
		(organizationId) => !input.viewableOrganizationIds.has(organizationId),
	);
	return {
		status: "ok",
		organizationIds: [
			...linksOutsideViewableRange,
			...validation.organizationIds,
		],
	};
};
