import type { OrganizationId, PositionId } from "../shared/ids";

export type UserOrganizationPosition = {
	userId: string;
	organizationId: OrganizationId;
	positionId: PositionId;
};
