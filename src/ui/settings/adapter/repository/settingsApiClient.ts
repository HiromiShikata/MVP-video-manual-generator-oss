import { ApiRequestError, apiFetch } from "../../../app/apiFetch";
export type SettingsData = { displayName: string; tenantName: string | null };
export type SettingsSaveResult =
	{ ok: true; data?: SettingsData } | { ok: false; errorCode: string };
const save = async (
	path: string,
	body: unknown,
): Promise<SettingsSaveResult> => {
	const response = await apiFetch(path, {
		method: "PUT",
		headers: { "content-type": "application/json" },
		credentials: "include",
		body: JSON.stringify(body),
	});
	if (response.ok)
		return response.status === 204
			? { ok: true }
			: { ok: true, data: (await response.json()) as SettingsData };
	const result = (await response.json()) as { error?: string };
	const knownErrors = new Set([
		"forbidden",
		"invalidDisplayName",
		"invalidNewPassword",
		"currentPasswordMismatch",
		"invalidTenantName",
		"invalidRequest",
	]);
	return {
		ok: false,
		errorCode:
			result.error !== undefined && knownErrors.has(result.error)
				? result.error
				: "unknown",
	};
};
export const fetchSettings = async (): Promise<SettingsData> => {
	const response = await apiFetch("/api/settings", { credentials: "include" });
	if (!response.ok)
		throw new Error(`Settings request failed: ${response.status}`);
	return (await response.json()) as SettingsData;
};
export const signOut = async (): Promise<void> => {
	const response = await apiFetch("/api/sessions", {
		method: "DELETE",
		credentials: "include",
	});
	if (!response.ok) throw new ApiRequestError(response.status);
};
export const saveDisplayName = (displayName: string) =>
	save("/api/settings/display-name", { displayName });
export const savePassword = (input: {
	currentPassword: string;
	newPassword: string;
}) => save("/api/settings/password", input);
export const saveTenantName = (tenantName: string) =>
	save("/api/settings/tenant-name", { tenantName });
