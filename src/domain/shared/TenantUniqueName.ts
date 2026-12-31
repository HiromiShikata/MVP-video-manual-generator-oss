export const maxTenantNameLength = 100;

export type TenantUniqueNameError =
	| { code: "required"; message: string }
	| { code: "tooLong"; message: string }
	| { code: "duplicateInDatabase"; message: string };

export type TenantUniqueNameResult =
	| { status: "ok"; name: string }
	| { status: "error"; error: TenantUniqueNameError };

// One naming rule for organizations, positions and their bulk imports: the
// name is trimmed, required, at most 100 characters, and unique in the tenant.
export const validateTenantUniqueName = (input: {
	label: string;
	name: string;
	existingNames: readonly string[];
}): TenantUniqueNameResult => {
	const name = input.name.trim();
	if (name === "")
		return {
			status: "error",
			error: { code: "required", message: `${input.label}は必須です` },
		};
	if ([...name].length > maxTenantNameLength)
		return {
			status: "error",
			error: {
				code: "tooLong",
				message: `${input.label}は${maxTenantNameLength}字以内で入力してください`,
			},
		};
	if (input.existingNames.includes(name))
		return {
			status: "error",
			error: {
				code: "duplicateInDatabase",
				message: `同じ${input.label}が登録済みです`,
			},
		};
	return { status: "ok", name };
};
