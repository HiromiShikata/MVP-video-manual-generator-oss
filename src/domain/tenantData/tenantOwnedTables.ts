export type TenantOwnershipPath =
	| "tenant_id"
	| "unconfirmed"
	| `${string} -> ${string}`;
export const TENANT_OWNED_TABLES: readonly {
	tableName: string;
	ownershipPath: TenantOwnershipPath;
}[] = [
	{ tableName: "organizations", ownershipPath: "tenant_id" },
	{ tableName: "positions", ownershipPath: "tenant_id" },
	{ tableName: "roles", ownershipPath: "tenant_id" },
	{ tableName: "users", ownershipPath: "tenant_id" },
	{ tableName: "work_analyses", ownershipPath: "tenant_id" },
	{ tableName: "works", ownershipPath: "work_analysis_id -> work_analyses" },
	{ tableName: "work_occurrences", ownershipPath: "work_id -> works" },
	{ tableName: "work_user_statistics", ownershipPath: "work_id -> works" },
	{ tableName: "recording_analysis_failures", ownershipPath: "tenant_id" },
	{ tableName: "recordings", ownershipPath: "recorder_user_id -> users" },
	{ tableName: "recording_segments", ownershipPath: "unconfirmed" },
	{ tableName: "manuals", ownershipPath: "work_id -> works" },
	{ tableName: "manual_versions", ownershipPath: "manual_id -> manuals" },
	{ tableName: "manual_feedbacks", ownershipPath: "manual_id -> manuals" },
	{
		tableName: "video_edit_instructions",
		ownershipPath: "manual_id -> manuals",
	},
	{
		tableName: "manual_generation_failures",
		ownershipPath: "work_id -> works",
	},
	{ tableName: "work_sharing_requests", ownershipPath: "work_id -> works" },
	{
		tableName: "work_sharing_sessions",
		ownershipPath: "work_sharing_request_id -> work_sharing_requests",
	},
	{
		tableName: "sharing_messages",
		ownershipPath: "work_sharing_session_id -> work_sharing_sessions",
	},
	{ tableName: "role_permissions", ownershipPath: "unconfirmed" },
	{ tableName: "user_roles", ownershipPath: "user_id -> users" },
	{
		tableName: "user_organization_positions",
		ownershipPath: "user_id -> users",
	},
	{ tableName: "sessions", ownershipPath: "user_id -> users" },
	{ tableName: "usage_counts", ownershipPath: "user_id -> users" },
	{ tableName: "tenants", ownershipPath: "tenant_id" },
	{ tableName: "tenant_contracts", ownershipPath: "tenant_id" },
];
export const NOT_TENANT_OWNED_TABLES = ["tenant_deletions"] as const;
