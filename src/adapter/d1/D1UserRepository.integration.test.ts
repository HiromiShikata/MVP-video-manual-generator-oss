import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPlatformProxy, type PlatformProxy } from "wrangler";
import type { User } from "../../domain/user/User";
import type { D1Database } from "./D1Database";
import type { D1Like } from "./D1Like";
import { D1UserRepository } from "./D1UserRepository";

const persistDirectory = mkdtempSync(join(tmpdir(), "d1-user-assignments-"));
type Proxy = PlatformProxy<{ DB: D1Like }>;
let proxy: Proxy;

const applyMigration = async (fileName: string) => {
	const sql = readFileSync(join(process.cwd(), "migrations", fileName), "utf8");
	for (const statement of sql
		.split(";")
		.map((value) => value.trim())
		.filter(Boolean))
		await proxy.env.DB.prepare(statement).bind().run();
};

beforeAll(async () => {
	proxy = await getPlatformProxy<{ DB: D1Like }>({
		environment: "staging",
		persist: { path: persistDirectory },
	});
	for (const fileName of readdirSync(
		join(process.cwd(), "migrations"),
	).sort()) {
		if (fileName.endsWith(".sql")) await applyMigration(fileName);
	}
	await proxy.env.DB.prepare(
		"INSERT INTO tenants (tenant_id, tenant_name) VALUES (?, ?)",
	)
		.bind("tenant-1", "Tenant")
		.run();
	await proxy.env.DB.prepare(
		"INSERT INTO organizations (organization_id, tenant_id, organization_name) VALUES (?, ?, ?)",
	)
		.bind("organization-1", "tenant-1", "Organization")
		.run();
	await proxy.env.DB.prepare(
		"INSERT INTO positions (position_id, tenant_id, position_rank, position_name) VALUES (?, ?, ?, ?)",
	)
		.bind("position-1", "tenant-1", 1, "Position")
		.run();
	await proxy.env.DB.prepare(
		"INSERT INTO roles (role_id, tenant_id, role_kind, role_name, permission_codes) VALUES (?, ?, ?, ?, ?)",
	)
		.bind("role-1", "tenant-1", "tenantDefined", "Role", "[]")
		.run();
	await proxy.env.DB.prepare(
		"INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES (?, ?, ?, ?, ?, ?)",
	)
		.bind("user-1", "tenant-1", "User", "user@example.test", "hash", "active")
		.run();
}, 120000);

afterAll(async () => {
	await proxy.dispose();
	rmSync(persistDirectory, { recursive: true, force: true });
});

describe("D1UserRepository user assignments against local D1", () => {
	it("round-trips roles, organization positions, and viewable organizations", async () => {
		const user: User = {
			userId: "user-1" as User["userId"],
			tenantId: "tenant-1" as User["tenantId"],
			displayName: "User",
			loginEmail: "user@example.test",
			roleIds: ["role-1"],
			userOrganizationPositions: [
				{
					userId: "user-1",
					organizationId: "organization-1",
					positionId: "position-1",
				},
			],
			userOrganizations: [
				{ userId: "user-1", organizationId: "organization-1" },
			],
			accountStatus: "active",
		};
		const repository = new D1UserRepository(
			proxy.env.DB as unknown as D1Database,
		);
		await repository.updateUserAssignments({ user });
		expect(await repository.findUserById(user.userId)).toEqual(user);
	});

	it("enforces the user and organization primary key", async () => {
		await expect(
			proxy.env.DB.prepare(
				"INSERT INTO user_organizations (user_id, organization_id) VALUES (?, ?)",
			)
				.bind("user-1", "organization-1")
				.run(),
		).rejects.toThrow();
	});
});
