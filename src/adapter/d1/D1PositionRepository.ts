import type { Position } from "../../domain/position/Position";
import type { PositionRepository } from "../../domain/position/PositionRepository";
import type { TenantId } from "../../domain/shared/ids";
import { type D1Database, runBatch } from "./D1Database";

const map = (row: Record<string, unknown>): Position => ({
	positionId: row.position_id as string,
	tenantId: row.tenant_id as TenantId,
	positionRank: row.position_rank as number,
	positionName: row.position_name as string,
});
export class D1PositionRepository implements PositionRepository {
	constructor(private readonly database: D1Database) {}
	async listPositions(input: { tenantId: TenantId | null }) {
		const statement =
			input.tenantId === null
				? this.database.prepare("SELECT * FROM positions")
				: this.database
						.prepare("SELECT * FROM positions WHERE tenant_id = ?")
						.bind(input.tenantId);
		return (await statement.all<Record<string, unknown>>()).results.map(map);
	}
	async savePosition(position: Position) {
		await this.database
			.prepare(
				"INSERT INTO positions (position_id, tenant_id, position_rank, position_name) VALUES (?, ?, ?, ?)",
			)
			.bind(
				position.positionId,
				position.tenantId,
				position.positionRank,
				position.positionName ?? "",
			)
			.run();
	}
	async savePositions(positions: Position[]) {
		await runBatch(
			this.database,
			positions.map((position) =>
				this.database
					.prepare(
						"INSERT INTO positions (position_id, tenant_id, position_rank, position_name) VALUES (?, ?, ?, ?)",
					)
					.bind(
						position.positionId,
						position.tenantId,
						position.positionRank,
						position.positionName ?? "",
					),
			),
		);
	}
}
