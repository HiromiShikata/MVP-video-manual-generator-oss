import { useEffect, useState } from "react";
import type { SettingsData } from "./settingsApiClient";
import {
	fetchSettings,
	saveDisplayName,
	savePassword,
	saveTenantName,
} from "./settingsApiClient";
export const useSettings = () => {
	const [settings, setSettings] = useState<SettingsData>({
		displayName: "",
		tenantName: null,
	});
	const [errors, setErrors] = useState<{
		displayName: string | null;
		password: string | null;
		tenantName: string | null;
	}>({ displayName: null, password: null, tenantName: null });
	useEffect(() => {
		void fetchSettings().then(setSettings);
	}, []);
	const updateDisplayName = async (displayName: string) => {
		const result = await saveDisplayName(displayName);
		if (result.ok) {
			setSettings((current) => ({ ...current, ...result.data }));
			setErrors((current) => ({ ...current, displayName: null }));
		} else
			setErrors((current) => ({ ...current, displayName: result.errorCode }));
		return result;
	};
	const updatePassword = async (input: {
		currentPassword: string;
		newPassword: string;
	}) => {
		const result = await savePassword(input);
		setErrors((current) => ({
			...current,
			password: result.ok ? null : result.errorCode,
		}));
	};
	const updateTenantName = async (tenantName: string) => {
		const result = await saveTenantName(tenantName);
		if (result.ok) {
			setSettings((current) => ({ ...current, ...result.data }));
			setErrors((current) => ({ ...current, tenantName: null }));
		} else
			setErrors((current) => ({ ...current, tenantName: result.errorCode }));
		return result;
	};
	return {
		settings,
		errors,
		updateDisplayName,
		updatePassword,
		updateTenantName,
	};
};
