import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import type { TenantId, UserId, WorkNoteId } from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { WorkNote } from "../../domain/work/WorkNote";
import type { D1Database, D1Statement } from "./D1Database";
import {
	D1UserRegisteredWorkRepository,
	D1WorkNoteRepository,
} from "./D1WorkNoteRepository";

const createSqliteD1 = (database: DatabaseSync): D1Database => ({
	prepare: (sql: string): D1Statement => {
		const statement = (values: unknown[]): D1Statement => ({
			bind: (...next: unknown[]) => statement(next),
			run: async () => database.prepare(sql).run(...(values as never[])),
			all: async <T>() => ({
				results: database.prepare(sql).all(...(values as never[])) as T[],
			}),
			first: async <T>() =>
				(database.prepare(sql).get(...(values as never[])) as T | undefined) ??
				null,
		});
		return statement([]);
	},
});

const migrationFiles = readdirSync("migrations")
	.filter((file) => file.endsWith(".sql"))
	.sort();

const createDatabase = (files: string[] = migrationFiles) => {
	const database = new DatabaseSync(":memory:");
	database.exec("PRAGMA foreign_keys = OFF;");
	for (const file of files)
		database.exec(readFileSync(`migrations/${file}`, "utf8"));
	database.exec(
		`INSERT INTO tenants (tenant_id, tenant_name) VALUES ('tenant-a', 'A'), ('tenant-b', 'B');
		 INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES ('user-a', 'tenant-a', 'A user', 'a@example.com', 'hash', 'active');`,
	);
	return database;
};

const tenantA = "tenant-a" as TenantId;
const tenantB = "tenant-b" as TenantId;
const createdAt = "2026-12-31T01:00:00.000Z" as UtcIso8601;

const note = (id: string, tenant: TenantId, text = "step"): WorkNote => ({
	workNoteId: id as WorkNoteId,
	workId: "work-1",
	tenantId: tenant,
	authorUserId: "user-a" as UserId,
	inputKind: "text",
	noteText: text,
	createdAt,
});

describe("migration 0015_work_note", () => {
	it("creates the tables when applied after the earlier migrations", () => {
		const database = createDatabase();
		const tables = database
			.prepare(
				"SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('user_registered_works', 'work_notes') ORDER BY name",
			)
			.all() as Array<{ name: string }>;
		expect(tables.map((table) => table.name)).toEqual([
			"user_registered_works",
			"work_notes",
		]);
	});

	it("rejects a blank note and an unknown input kind", () => {
		const database = createDatabase();
		expect(() =>
			database.exec(
				"INSERT INTO work_notes VALUES ('n1', 'work-1', 'tenant-a', 'user-a', 'text', '   ', '2026-12-31T01:00:00.000Z')",
			),
		).toThrow();
		expect(() =>
			database.exec(
				"INSERT INTO work_notes VALUES ('n2', 'work-1', 'tenant-a', 'user-a', 'image', 'text', '2026-12-31T01:00:00.000Z')",
			),
		).toThrow();
	});

	it("rejects a blank user-registered work name", () => {
		const database = createDatabase();
		expect(() =>
			database.exec(
				"INSERT INTO user_registered_works VALUES ('w1', 'tenant-a', ' ', 'user-a', '2026-12-31T01:00:00.000Z')",
			),
		).toThrow();
	});
});

describe("D1WorkNoteRepository", () => {
	it("saves and lists notes for one tenant only", async () => {
		const database = createDatabase();
		const repository = new D1WorkNoteRepository(createSqliteD1(database));

		await repository.saveWorkNote({
			tenantId: tenantA,
			workNote: note("n1", tenantA),
		});
		await repository.saveWorkNote({
			tenantId: tenantB,
			workNote: note("n2", tenantB),
		});

		expect(
			(await repository.listWorkNotesByTenant({ tenantId: tenantA })).map(
				(item) => item.workNoteId,
			),
		).toEqual(["n1"]);
		expect(
			(await repository.listWorkNotesByTenant({ tenantId: tenantB })).map(
				(item) => item.workNoteId,
			),
		).toEqual(["n2"]);
		expect(
			await repository.listWorkNotesByWork({
				tenantId: tenantA,
				workId: "work-1",
			}),
		).toHaveLength(1);
		expect(
			await repository.listWorkNotesByWork({
				tenantId: tenantA,
				workId: "other",
			}),
		).toEqual([]);
	});

	it("finds a note only inside its own tenant", async () => {
		const database = createDatabase();
		const repository = new D1WorkNoteRepository(createSqliteD1(database));
		await repository.saveWorkNote({
			tenantId: tenantA,
			workNote: note("n1", tenantA, "voice text"),
		});

		expect(
			await repository.findWorkNoteById({
				tenantId: tenantA,
				workNoteId: "n1" as WorkNoteId,
			}),
		).toEqual(note("n1", tenantA, "voice text"));
		expect(
			await repository.findWorkNoteById({
				tenantId: tenantB,
				workNoteId: "n1" as WorkNoteId,
			}),
		).toBeNull();
	});

	it("refuses to save a note into another tenant", async () => {
		const database = createDatabase();
		const repository = new D1WorkNoteRepository(createSqliteD1(database));
		await expect(
			repository.saveWorkNote({
				tenantId: tenantB,
				workNote: note("n1", tenantA),
			}),
		).rejects.toThrow("tenant");
	});
});

describe("D1UserRegisteredWorkRepository", () => {
	it("saves a work and reads it back within its tenant", async () => {
		const database = createDatabase();
		const repository = new D1UserRegisteredWorkRepository(
			createSqliteD1(database),
		);

		await repository.saveUserRegisteredWork({
			work: {
				workId: "w1",
				tenantId: tenantA,
				workName: "packing",
				workOrigin: "userRegistration",
				registeredByUserId: "user-a" as UserId,
			},
			registeredAt: createdAt,
		});

		expect(
			await repository.listUserRegisteredWorksByTenant({ tenantId: tenantA }),
		).toEqual([
			{
				workId: "w1",
				tenantId: tenantA,
				workName: "packing",
				workOrigin: "userRegistration",
				registeredByUserId: "user-a",
			},
		]);
		expect(
			await repository.listUserRegisteredWorksByTenant({ tenantId: tenantB }),
		).toEqual([]);
		expect(
			await repository.findUserRegisteredWorkById({
				tenantId: tenantB,
				workId: "w1",
			}),
		).toBeNull();
	});
});
