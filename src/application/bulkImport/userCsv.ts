import type { BulkValidationOutcome } from "./bulkImportTypes";
import { rowError, validateRows } from "./validation";
export const userCsvColumns = [
	"displayName",
	"loginEmail",
	"password",
	"roleName",
	"organizationName",
	"positionName",
] as const;
export type UserImportRecord = {
	displayName: string;
	loginEmail: string;
	password: string;
	roleId: string;
	memberships: { organizationId: string; positionId: string }[];
};
export function validateUserCsv(input: {
	csvText: string;
	existingLoginEmails: readonly string[];
	roles: readonly { roleId: string; roleName: string }[];
	organizations: readonly {
		organizationId: string;
		organizationName: string;
	}[];
	positions: readonly { positionId: string; positionName: string }[];
	tenantRoleNames?: readonly string[];
}): BulkValidationOutcome<UserImportRecord> {
	const existing = new Set(
		input.existingLoginEmails.map((email) => email.toLowerCase()),
	);
	const seen = new Set<string>();
	return validateRows(
		input.csvText,
		userCsvColumns,
		(values) => {
			const displayName = values.displayName.trim();
			const loginEmail = values.loginEmail.trim();
			const password = values.password;
			const roleName = values.roleName.trim();
			const errors = [];
			for (const [column, value] of [
				["displayName", displayName],
				["loginEmail", loginEmail],
				["password", password],
				["roleName", roleName],
			] as const)
				if (!value) errors.push(rowError(column, "required", "必須です"));
			if (loginEmail && !/^\S+@\S+\.\S+$/.test(loginEmail))
				errors.push(
					rowError(
						"loginEmail",
						"invalidFormat",
						"メールアドレスの形式が不正です",
					),
				);
			if (loginEmail && existing.has(loginEmail.toLowerCase()))
				errors.push(
					rowError(
						"loginEmail",
						"duplicateInDatabase",
						"メールアドレスが登録済みです",
					),
				);
			else if (loginEmail && seen.has(loginEmail.toLowerCase()))
				errors.push(
					rowError(
						"loginEmail",
						"duplicateInFile",
						"ファイル内で重複しています",
					),
				);
			if (loginEmail) seen.add(loginEmail.toLowerCase());
			if (password && password.length < 8)
				errors.push(
					rowError("password", "passwordTooShort", "パスワードは8文字以上です"),
				);
			const role = input.roles.find(
				(candidate) => candidate.roleName === roleName,
			);
			if (roleName && !role)
				errors.push(
					rowError(
						"roleName",
						(input.tenantRoleNames ?? []).includes(roleName)
							? "roleNotAssignable"
							: "unknownRole",
						"割り当てできないロールです",
					),
				);
			const organizations = values.organizationName
				.split(";")
				.map((value) => value.trim());
			const positions = values.positionName
				.split(";")
				.map((value) => value.trim());
			const bothEmpty =
				!values.organizationName.trim() && !values.positionName.trim();
			if (!bothEmpty && organizations.length !== positions.length)
				errors.push(
					rowError(
						"organizationName",
						"membershipCountMismatch",
						"組織と役職の数が一致しません",
					),
				);
			const memberships: UserImportRecord["memberships"] = [];
			const pairs = new Set<string>();
			if (!bothEmpty && organizations.length === positions.length)
				for (let index = 0; index < organizations.length; index += 1) {
					const organizationName = organizations[index];
					const positionName = positions[index];
					if (!organizationName)
						errors.push(
							rowError("organizationName", "required", "組織名は必須です"),
						);
					if (!positionName)
						errors.push(
							rowError("positionName", "required", "役職名は必須です"),
						);
					const organization = input.organizations.find(
						(candidate) => candidate.organizationName === organizationName,
					);
					const position = input.positions.find(
						(candidate) => candidate.positionName === positionName,
					);
					if (organizationName && !organization)
						errors.push(
							rowError(
								"organizationName",
								"unknownOrganization",
								"組織が見つかりません",
							),
						);
					if (positionName && !position)
						errors.push(
							rowError(
								"positionName",
								"unknownPosition",
								"役職が見つかりません",
							),
						);
					if (organization && position) {
						const key = `${organization.organizationId}:${position.positionId}`;
						if (pairs.has(key))
							errors.push(
								rowError(
									"organizationName",
									"duplicateMembership",
									"所属の組み合わせが重複しています",
								),
							);
						pairs.add(key);
						memberships.push({
							organizationId: organization.organizationId,
							positionId: position.positionId,
						});
					}
				}
			return {
				record:
					errors.length || !role
						? undefined
						: {
								displayName,
								loginEmail,
								password,
								roleId: role.roleId,
								memberships,
							},
				errors,
			};
		},
		["displayName", "loginEmail", "roleName", "organizationName"],
	);
}
