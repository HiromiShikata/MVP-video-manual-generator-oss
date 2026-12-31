import { positionCsvColumns } from "../../application/bulkImport/positionCsv";
import { BulkUploadPanel } from "../bulk-upload/BulkUploadPanel";
import { bulkDisplayColumns } from "../bulk-upload/bulkDisplayColumns";
import { withEmptyStateFlagOn } from "../EmptyListLine";
import { PositionsPage } from "./PositionsPage";
export default {
	title: "Pages/PositionsPage",
	component: PositionsPage,
	decorators: [withEmptyStateFlagOn],
};
export const Default = {
	args: {
		positions: [
			{ positionId: "position-1", positionName: "部長", positionRank: 3 },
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
				resource="positions"
				columns={positionCsvColumns}
				displayColumns={bulkDisplayColumns.positions}
				onValidate={unusedBulkReply}
				onRegister={unusedBulkReply}
				onRegistered={() => undefined}
			/>
		),
	},
};

export const Empty = {
	args: {
		positions: [],
		tenants: [{ tenantId: "tenant-1", tenantName: "Tenant One" }],
	},
};
