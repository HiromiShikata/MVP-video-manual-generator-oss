import { PositionsPage } from "./PositionsPage";
export default { title: "Pages/PositionsPage", component: PositionsPage };
export const Default = {
	args: {
		positions: [
			{ positionId: "position-1", positionName: "部長", positionRank: 3 },
		],
		tenants: [{ tenantId: "tenant-1", tenantName: "Tenant One" }],
	},
};
