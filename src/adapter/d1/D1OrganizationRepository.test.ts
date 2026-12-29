import { describe, expect, it } from "vitest";
import type { Organization } from "../../domain/organization/Organization";
import type { D1Database, D1Statement } from "./D1Database";
import { D1OrganizationRepository } from "./D1OrganizationRepository";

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

const organizations: Organization[] = [
	{ organizationId: "org-1", tenantId: "tenant-1", organizationName: "Sales" },
	{ organizationId: "org-2", tenantId: "tenant-1", organizationName: "Ops" },
];

const insertQuery =
	"INSERT INTO organizations (organization_id, tenant_id, organization_name) VALUES (?, ?, ?)";

describe("D1OrganizationRepository.saveOrganizations", () => {
	it("writes one insert per entry through a single batch call", async () => {
		const database = new RecordingD1Database();
		const repository = new D1OrganizationRepository(
			database as unknown as D1Database,
		);
		await repository.saveOrganizations(organizations);
		expect(database.batches).toHaveLength(1);
		expect(database.batches[0]).toEqual([
			{ query: insertQuery, values: ["org-1", "tenant-1", "Sales"] },
			{ query: insertQuery, values: ["org-2", "tenant-1", "Ops"] },
		]);
		expect(database.directRuns).toEqual([]);
	});

	it("writes nothing for an empty array", async () => {
		const database = new RecordingD1Database();
		const repository = new D1OrganizationRepository(
			database as unknown as D1Database,
		);
		await repository.saveOrganizations([]);
		const inserts = database.batches
			.flat()
			.filter((statement) => statement.query.startsWith("INSERT"));
		expect(inserts).toEqual([]);
		expect(database.directRuns).toEqual([]);
	});

	it("propagates a rejected batch to the caller", async () => {
		const database = new RecordingD1Database();
		database.batchError = new Error("UNIQUE constraint failed");
		const repository = new D1OrganizationRepository(
			database as unknown as D1Database,
		);
		await expect(repository.saveOrganizations(organizations)).rejects.toThrow(
			"UNIQUE constraint failed",
		);
	});
});
