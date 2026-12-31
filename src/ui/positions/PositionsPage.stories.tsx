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

export const Empty = {
	args: {
		positions: [],
		tenants: [{ tenantId: "tenant-1", tenantName: "Tenant One" }],
	},
};
