import type { TenantId } from "../shared/ids";
import type { Position } from "./Position";
export interface PositionRepository {
	listPositions(input: { tenantId: TenantId | null }): Promise<Position[]>;
	savePosition(position: Position): Promise<void>;
	savePositions(positions: Position[]): Promise<void>;
}
