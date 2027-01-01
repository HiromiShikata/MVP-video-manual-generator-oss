import { withEmptyStateFlagOn } from "../EmptyListLine";
import { RolesPage } from "./RolesPage";
export default {
	title: "Pages/RolesPage",
	component: RolesPage,
	decorators: [withEmptyStateFlagOn],
};
export const Default = {
	args: {
		roles: [
			{
				roleId: "role-1",
				roleName: "編集者",
				roleKind: "tenantDefined" as const,
				permissionCodes: ["registerUser"] as const,
			},
		],
		tenants: [{ tenantId: "tenant-1", tenantName: "Tenant One" }],
	},
};

export const WithSkillMapPermissions = {
	args: {
		roles: [
			{
				roleId: "role-2",
				roleName: "人事",
				roleKind: "tenantDefined" as const,
				permissionCodes: ["exportProficiency"] as const,
			},
		],
		skillMapEnabled: true,
	},
};

export const Empty = {
	args: {
		roles: [],
		tenants: [{ tenantId: "tenant-1", tenantName: "Tenant One" }],
	},
};

export const LongRoleName = {
	args: {
		roles: [
			{
				roleId: "role-long",
				roleName:
					"顧客対応と売上管理と在庫確認と店舗間の調整をまとめて担当する長い名前のロール",
				roleKind: "tenantDefined" as const,
				permissionCodes: ["shareKnowledge", "registerUser"] as const,
			},
		],
		tenants: [{ tenantId: "tenant-1", tenantName: "Tenant One" }],
	},
};
