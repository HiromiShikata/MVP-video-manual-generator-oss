import { describe, expect, it } from "vitest";
import type { Position } from "../../domain/position/Position";
import type { PositionId, TenantId } from "../../domain/shared/ids";
import type { D1Database, D1Statement } from "./D1Database";
import { D1PositionRepository } from "./D1PositionRepository";

type RecordedStatement = { query: string; values: unknown[] };

class RecordingD1Database {
	readonly batches: RecordedStatement[][] = [];
	readonly directRuns: RecordedStatement[] = [];
	batchError: Error | null = null;
	private readonly records = new Map<D1Statement, RecordedStatement>();
	prepare(query: string): D1Statement {
		const record: RecordedStatement = { query, values: [] };
		const statement: D1Statement = {
			bind: (...values) => {
				record.values = values;
				return statement;
			},
			first: async <T>() => null as T | null,
			all: async <T>() => ({ results: [] as T[] }),
			run: async () => {
				this.directRuns.push(record);
				return undefined;
			},
		};
		this.records.set(statement, record);
		return statement;
	}
	async batch(statements: D1Statement[]): Promise<unknown[]> {
		const recorded = statements.map((statement) => {
			const record = this.records.get(statement);
			if (record === undefined) throw new Error("unknown statement");
			return record;
		});
		this.batches.push(recorded);
		if (this.batchError !== null) throw this.batchError;
		return recorded.map(() => undefined);
	}
}

const positions: Position[] = [
	{
		positionId: "pos-1" as PositionId,
		tenantId: "tenant-1" as TenantId,
		positionRank: 1,
		positionName: "Manager",
	},
	{
		positionId: "pos-2" as PositionId,
		tenantId: "tenant-1" as TenantId,
		positionRank: 2,
	},
];

const insertQuery =
	"INSERT INTO positions (position_id, tenant_id, position_rank, position_name) VALUES (?, ?, ?, ?)";

describe("D1PositionRepository.savePositions", () => {
	it("writes one insert per entry through a single batch call", async () => {
		const database = new RecordingD1Database();
		const repository = new D1PositionRepository(
			database as unknown as D1Database,
		);
		await repository.savePositions(positions);
		expect(database.batches).toHaveLength(1);
		expect(database.batches[0]).toEqual([
			{ query: insertQuery, values: ["pos-1", "tenant-1", 1, "Manager"] },
			{ query: insertQuery, values: ["pos-2", "tenant-1", 2, ""] },
		]);
		expect(database.directRuns).toEqual([]);
	});

	it("writes nothing for an empty array", async () => {
		const database = new RecordingD1Database();
		const repository = new D1PositionRepository(
			database as unknown as D1Database,
		);
		await repository.savePositions([]);
		const inserts = database.batches
			.flat()
			.filter((statement) => statement.query.startsWith("INSERT"));
		expect(inserts).toEqual([]);
		expect(database.directRuns).toEqual([]);
	});

	it("propagates a rejected batch to the caller", async () => {
		const database = new RecordingD1Database();
		database.batchError = new Error("UNIQUE constraint failed");
		const repository = new D1PositionRepository(
			database as unknown as D1Database,
		);
		await expect(repository.savePositions(positions)).rejects.toThrow(
			"UNIQUE constraint failed",
		);
	});
});
