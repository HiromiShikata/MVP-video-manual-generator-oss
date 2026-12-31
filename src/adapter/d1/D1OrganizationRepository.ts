import type { Organization } from "../../domain/organization/Organization";
import type { OrganizationRepository } from "../../domain/organization/OrganizationRepository";
import type { TenantId } from "../../domain/shared/ids";
import { type D1Database, runBatch } from "./D1Database";

const map = (row: Record<string, unknown>): Organization => ({
	organizationId: row.organization_id as string,
	tenantId: row.tenant_id as string,
	organizationName: row.organization_name as string,
});
export class D1OrganizationRepository implements OrganizationRepository {
	constructor(private readonly database: D1Database) {}
	async listOrganizations(input: { tenantId: TenantId | null }) {
		const statement =
			input.tenantId === null
				? this.database.prepare("SELECT * FROM organizations")
				: this.database
						.prepare("SELECT * FROM organizations WHERE tenant_id = ?")
						.bind(input.tenantId);
		return (await statement.all<Record<string, unknown>>()).results.map(map);
	}
	async saveOrganization(organization: Organization) {
		await this.database
			.prepare(
				"INSERT INTO organizations (organization_id, tenant_id, organization_name) VALUES (?, ?, ?)",
			)
			.bind(
				organization.organizationId,
				organization.tenantId,
				organization.organizationName,
			)
			.run();
	}
	async saveOrganizations(organizations: Organization[]) {
		await runBatch(
			this.database,
			organizations.map((organization) =>
				this.database
					.prepare(
						"INSERT INTO organizations (organization_id, tenant_id, organization_name) VALUES (?, ?, ?)",
					)
					.bind(
						organization.organizationId,
						organization.tenantId,
						organization.organizationName,
					),
			),
		);
	}
}
