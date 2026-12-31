import type { BulkDisplayColumn } from "./BulkUploadPanel";

export const bulkDisplayColumns = {
	users: [
		{ column: "displayName", label: "名前" },
		{ column: "loginEmail", label: "メール" },
		{ column: "organizationName", label: "組織" },
		{ column: "roleName", label: "ロール" },
	],
	organizations: [{ column: "organizationName", label: "組織名" }],
	positions: [
		{ column: "positionName", label: "役職名" },
		{ column: "positionRank", label: "ランク" },
	],
} as const satisfies Record<string, readonly BulkDisplayColumn[]>;
