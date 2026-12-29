import { buildInitialAccountStatements } from "../../src/application/initialAccount";
import { hashPassword } from "../../src/domain/account/hashPassword";
import {
	createTenantAdministratorRole,
	createTenantDefinedRole,
} from "../../src/domain/role/Role";
import type { UtcIso8601 } from "../../src/domain/shared/UtcIso8601";
import type {
	OrganizationId,
	PositionId,
	RoleId,
	TenantId,
	UserId,
} from "../../src/domain/shared/ids";
import {
	e2eDisplayName,
	e2eLoginEmail,
	e2eLoginPassword,
	e2eOrganizationName,
	e2ePositionName,
	e2eTenantName,
	e2eTotpMemberDisplayName,
	e2eTotpMemberLoginEmail,
	e2eTotpMemberLoginPassword,
	e2eTotpOwnerDisplayName,
	e2eTotpOwnerLoginEmail,
	e2eTotpOwnerLoginPassword,
	e2eTotpTenantName,
	e2eVoiceSharingRequestId,
	e2eWorkId,
	e2eWorkName,
	e2eWorkSharingRequestId,
} from "../../src/e2e/loginFixture";

const tenantId = "tenant-e2e" as TenantId;
const role = createTenantAdministratorRole(tenantId);
const statements = buildInitialAccountStatements({
	tenantId,
	tenantName: e2eTenantName,
	organizationId: "organization-e2e" as OrganizationId,
	organizationName: e2eOrganizationName,
	positionId: "position-e2e" as PositionId,
	positionRank: 1,
	positionName: e2ePositionName,
	roleId: "role-e2e-owner" as RoleId,
	roleKind: role.roleKind,
	roleName: role.roleName,
	permissionCodes: [...role.permissionCodes],
	userId: "user-e2e-owner" as UserId,
	displayName: e2eDisplayName,
	loginEmail: e2eLoginEmail,
	passwordHash: await hashPassword(e2eLoginPassword),
	createdAt: new Date().toISOString() as UtcIso8601,
});

const sqlLiteral = (value: unknown): string => {
	if (value === null) return "NULL";
	if (typeof value === "number") return String(value);
	return `'${String(value).replaceAll("'", "''")}'`;
};

for (const statement of statements) {
	let valueIndex = 0;
	const query = statement.query.replaceAll("?", () =>
		sqlLiteral(statement.values[valueIndex++]),
	);
	process.stdout.write(`${query};\n`);
}

const totpTenantId = "tenant-e2e-totp" as TenantId;
const totpOwnerRole = createTenantAdministratorRole(totpTenantId);
const totpMemberRoleResult = createTenantDefinedRole({
	tenantId: totpTenantId,
	roleName: "一般利用者",
	permissionCodes: [],
});
if (totpMemberRoleResult.status === "error") throw new Error("member role");
const totpMemberRole = totpMemberRoleResult.role;
const totpOwnerStatements = buildInitialAccountStatements({
	tenantId: totpTenantId,
	tenantName: e2eTotpTenantName,
	organizationId: "organization-e2e-totp" as OrganizationId,
	organizationName: "E2E 二要素認証組織",
	positionId: "position-e2e-totp" as PositionId,
	positionRank: 1,
	positionName: "E2E 二要素認証役職",
	roleId: "role-e2e-totp-owner" as RoleId,
	roleKind: totpOwnerRole.roleKind,
	roleName: totpOwnerRole.roleName,
	permissionCodes: [...totpOwnerRole.permissionCodes],
	userId: "user-e2e-totp-owner" as UserId,
	displayName: e2eTotpOwnerDisplayName,
	loginEmail: e2eTotpOwnerLoginEmail,
	passwordHash: await hashPassword(e2eTotpOwnerLoginPassword),
	createdAt: new Date().toISOString() as UtcIso8601,
});
const totpMemberStatements = buildInitialAccountStatements({
	tenantId: totpTenantId,
	tenantName: e2eTotpTenantName,
	organizationId: "organization-e2e-totp" as OrganizationId,
	organizationName: "E2E 二要素認証組織",
	positionId: "position-e2e-totp" as PositionId,
	positionRank: 1,
	positionName: "E2E 二要素認証役職",
	roleId: "role-e2e-totp-member" as RoleId,
	roleKind: totpMemberRole.roleKind,
	roleName: totpMemberRole.roleName,
	permissionCodes: [],
	userId: "user-e2e-totp-member" as UserId,
	displayName: e2eTotpMemberDisplayName,
	loginEmail: e2eTotpMemberLoginEmail,
	passwordHash: await hashPassword(e2eTotpMemberLoginPassword),
	createdAt: new Date().toISOString() as UtcIso8601,
});
for (const statement of [...totpOwnerStatements, ...totpMemberStatements]) {
	let valueIndex = 0;
	const query = statement.query.replaceAll("?", () =>
		sqlLiteral(statement.values[valueIndex++]),
	);
	process.stdout.write(`${query};\n`);
}

process.stdout.write(
	`${[
		"INSERT INTO recordings (recording_id, recorder_user_id, started_at, stopped_at, recording_status) VALUES ('recording-e2e-monthly-close', 'user-e2e-owner', '2026-12-23T00:00:00.000Z', '2026-12-23T00:30:00.000Z', 'saved');",
		"INSERT INTO recording_segments (recording_id, segment_sequence_number, segment_byte_size, received_at) VALUES ('recording-e2e-monthly-close', 1, 20669, '2026-12-23T00:30:00.000Z');",
		"INSERT INTO work_analyses (work_analysis_id, tenant_id, analyzed_at, analyzed_recording_day_count) VALUES ('work-analysis-e2e', 'tenant-e2e', '2026-12-23T00:00:00.000Z', 3);",
		`INSERT INTO works (work_id, work_analysis_id, work_name, daily_occurrence_count, daily_time_spent_seconds) VALUES ('${e2eWorkId}', 'work-analysis-e2e', '${e2eWorkName}', 1, 1800);`,
		`INSERT INTO work_occurrences (work_id, recording_id, worker_user_id, start_offset_seconds, end_offset_seconds) VALUES ('${e2eWorkId}', 'recording-e2e-monthly-close', 'user-e2e-owner', 60, 1800);`,
		`INSERT INTO work_user_statistics (work_id, worker_user_id, daily_occurrence_count, daily_time_spent_seconds, working_time_share_percent) VALUES ('${e2eWorkId}', 'user-e2e-owner', 1, 1800, 100);`,
		`INSERT INTO work_sharing_requests (work_sharing_request_id, recipient_user_id, work_id, delivered_at, estimated_required_minutes, request_status) VALUES ('${e2eWorkSharingRequestId}', 'user-e2e-owner', '${e2eWorkId}', '2026-12-24T00:00:00.000Z', 30, 'unanswered');`,
		`INSERT INTO work_sharing_requests (work_sharing_request_id, recipient_user_id, work_id, delivered_at, estimated_required_minutes, request_status) VALUES ('${e2eVoiceSharingRequestId}', 'user-e2e-owner', '${e2eWorkId}', '2026-12-23T00:00:00.000Z', 30, 'unanswered');`,
	].join("\n")}\n`,
);
process.stdout.write(`
INSERT INTO work_analyses (work_analysis_id, tenant_id, analyzed_at, analyzed_recording_day_count)
VALUES ('work-analysis-manual-e2e', '${tenantId}', '2026-12-22T00:00:00.000Z', 3);
INSERT INTO works (work_id, work_analysis_id, work_name, daily_occurrence_count, daily_time_spent_seconds)
VALUES ('work-e2e', 'work-analysis-manual-e2e', 'E2E 業務', 1, 120);
INSERT INTO recordings (recording_id, recorder_user_id, started_at, stopped_at, recording_status)
VALUES ('recording-e2e', 'user-e2e-owner', '2026-12-24T00:00:00.000Z', '2026-12-24T00:02:00.000Z', 'saved');
INSERT INTO recording_segments (recording_id, segment_sequence_number, segment_byte_size, received_at)
VALUES ('recording-e2e', 1, 20669, '2026-12-24T00:02:00.000Z');
INSERT INTO work_occurrences (work_id, recording_id, worker_user_id, start_offset_seconds, end_offset_seconds)
VALUES ('work-e2e', 'recording-e2e', 'user-e2e-owner', 0, 120);
INSERT INTO manuals (manual_id, work_id, voice_reuse_allowed)
VALUES ('manual-e2e', 'work-e2e', 0);
INSERT INTO manual_versions (manual_id, manual_version_number, created_at, artifact_kinds)
VALUES ('manual-e2e', 1, '2026-12-24T00:03:00.000Z', '["document"]');
`);
