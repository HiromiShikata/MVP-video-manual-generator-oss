import type { TenantId } from "../../domain/shared/ids";
import type { Tenant } from "../../domain/tenant/Tenant";
import type { TenantRepository } from "../../domain/tenant/TenantRepository";
import type { D1Database } from "./D1Database";

export class D1TenantRepository implements TenantRepository {
	constructor(private readonly database: D1Database) {}

	async findTenantById(tenantId: TenantId): Promise<Tenant | null> {
		const row = await this.database
			.prepare("SELECT * FROM tenants WHERE tenant_id = ?")
			.bind(tenantId)
			.first<Record<string, unknown>>();
		return row === null
			? null
			: {
					tenantId: row.tenant_id as string,
					tenantName: row.tenant_name as string,
				};
	}

	async listTenants(): Promise<Tenant[]> {
		const result = await this.database
			.prepare(
				"SELECT tenant_id, tenant_name FROM tenants ORDER BY tenant_name",
			)
			.all<Record<string, unknown>>();
		return result.results.map((row) => ({
			tenantId: row.tenant_id as string,
			tenantName: row.tenant_name as string,
		}));
	}
	async updateTenantName(input: { tenantId: TenantId; tenantName: string }) {
		await this.database
			.prepare("UPDATE tenants SET tenant_name = ? WHERE tenant_id = ?")
			.bind(input.tenantName, input.tenantId)
			.run();
	}
}
