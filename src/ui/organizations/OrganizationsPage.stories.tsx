import { organizationCsvColumns } from "../../application/bulkImport/organizationCsv";
import { BulkUploadPanel } from "../bulk-upload/BulkUploadPanel";
import { bulkDisplayColumns } from "../bulk-upload/bulkDisplayColumns";
import { withEmptyStateFlagOn } from "../EmptyListLine";
import { OrganizationsPage } from "./OrganizationsPage";
export default {
	title: "Pages/OrganizationsPage",
	component: OrganizationsPage,
	decorators: [withEmptyStateFlagOn],
};
export const Default = {
	args: {
		organizations: [
			{ organizationId: "organization-1", organizationName: "営業部" },
		],
		tenants: [{ tenantId: "tenant-1", tenantName: "Tenant One" }],
	},
};

const unusedBulkReply = async () => ({ status: 200, body: {} });

export const WithCsvButton = {
	args: {
		...Default.args,
		bulkUploadEnabled: true,
		headerActions: (
			<BulkUploadPanel
				resource="organizations"
				columns={organizationCsvColumns}
				displayColumns={bulkDisplayColumns.organizations}
				onValidate={unusedBulkReply}
				onRegister={unusedBulkReply}
				onRegistered={() => undefined}
			/>
		),
	},
};

export const Empty = {
	args: {
		organizations: [],
		tenants: [{ tenantId: "tenant-1", tenantName: "Tenant One" }],
	},
};
