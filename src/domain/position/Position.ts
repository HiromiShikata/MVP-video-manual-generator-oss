import type { PositionId, TenantId } from "../shared/ids";

export interface Position {
	positionId?: PositionId;
	tenantId: TenantId;
	positionRank: number;
	positionName?: string;
}

export const canOutrankPosition = (
	seniorPosition: Position,
	juniorPosition: Position,
): boolean =>
	seniorPosition.tenantId === juniorPosition.tenantId &&
	seniorPosition.positionRank > juniorPosition.positionRank;
