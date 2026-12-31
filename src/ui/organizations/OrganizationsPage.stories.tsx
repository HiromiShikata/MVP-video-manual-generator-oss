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

export const LongOrganizationName = {
	args: {
		organizations: [
			{
				organizationId: "organization-long",
				organizationName:
					"営業推進本部第一支社と関連会社の顧客管理部門と情報共有の担当をまとめた長い名前の組織",
			},
		],
		tenants: [{ tenantId: "tenant-1", tenantName: "Tenant One" }],
	},
};

export const NameRejected = {
	args: {
		...Default.args,
		errorMessage: "組織名は100字以内で入力してください",
	},
};
