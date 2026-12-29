import { useEffect, useState } from "react";
import {
	MANUAL_FEATURE_FLAG,
	RECORDING_FEATURE_FLAG,
	TWO_FACTOR_AUTHENTICATION_FEATURE_FLAG,
	WORK_LIST_FEATURE_FLAG,
	WORK_SHARING_FEATURE_FLAG,
} from "../featureFlags";
import { AccountPage } from "./account/AccountPage";
import { AppShell } from "./app-shell/AppShell";
import { adminRouteCodes, routeLabels } from "./app-shell/routes";
import { useAppRoute } from "./app/useAppRoute";
import { useCurrentUser } from "./app/useCurrentUser";
import type { CurrentUser } from "./currentUser";
import { LoginPage } from "./login/LoginPage";
import { ManualPage } from "./manual";
import { OrganizationsPageContainer } from "./organizations/OrganizationsPageContainer";
import { PositionsPageContainer } from "./positions/PositionsPageContainer";
import { RecordingControlContainer } from "./recording/RecordingControlContainer";
import { RecordingDetailPageContainer } from "./recording/RecordingDetailPageContainer";
import { RecordingListPageContainer } from "./recording/RecordingListPageContainer";
import { RolesPageContainer } from "./roles/RolesPageContainer";
import { SettingsPage } from "./settings/SettingsPage";
import { UsersPageContainer } from "./users/UsersPageContainer";
import { WorkListPageContainer } from "./work-list/WorkListPageContainer";
import { WorkSharingRequestInboxPage } from "./work-sharing-inbox";

export function App({
	initialUser = null,
	workSharingEnabled,
	manualEnabled,
	recordingEnabled,
}: {
	initialUser?: CurrentUser | null;
	workSharingEnabled?: boolean;
	manualEnabled?: boolean;
	recordingEnabled?: boolean;
}) {
	const { user, setUser, loaded } = useCurrentUser(initialUser);
	const { activeRoute, activeDetailId, navigateTo } = useAppRoute();
	const [loadedFeatureFlags, setLoadedFeatureFlags] = useState<
		readonly string[] | null
	>(null);
	useEffect(() => {
		if (user === null) return;
		let active = true;
		const loadFeatureFlags = async () => {
			try {
				const response = await fetch("/api/feature-flags");
				if (!response.ok)
					throw new Error(`Feature flags request failed: ${response.status}`);
				const body = (await response.json()) as {
					enabledFeatureFlags: string[];
				};
				if (active) setLoadedFeatureFlags(body.enabledFeatureFlags);
			} catch (error) {
				console.error(error);
				if (active) setLoadedFeatureFlags([]);
			}
		};
		void loadFeatureFlags();
		return () => {
			active = false;
		};
	}, [user]);
	useEffect(() => {
		if (
			loadedFeatureFlags !== null &&
			user !== null &&
			(activeRoute === "account" || activeRoute === "settings") &&
			!(
				loadedFeatureFlags.includes(TWO_FACTOR_AUTHENTICATION_FEATURE_FLAG) &&
				(activeRoute === "account" ||
					(activeRoute === "settings" &&
						user.roleKind === "tenantAdministrator"))
			)
		) {
			navigateTo("requests");
		}
	}, [activeRoute, loadedFeatureFlags, navigateTo, user]);
	if (!loaded) return null;
	if (user === null) return <LoginPage onLoggedIn={setUser} />;
	const enabledFeatureFlags = loadedFeatureFlags ?? [];
	const showsWorkSharingInbox =
		(workSharingEnabled ??
			enabledFeatureFlags.includes(WORK_SHARING_FEATURE_FLAG)) &&
		activeRoute === "requests";
	const showsWorkList =
		enabledFeatureFlags.includes(WORK_LIST_FEATURE_FLAG) &&
		activeRoute === "works";
	const showsManualPage =
		(manualEnabled ?? enabledFeatureFlags.includes(MANUAL_FEATURE_FLAG)) &&
		activeRoute === "manuals";
	const recordingFeatureEnabled =
		recordingEnabled ?? enabledFeatureFlags.includes(RECORDING_FEATURE_FLAG);
	const twoFactorEnabled = enabledFeatureFlags.includes(
		TWO_FACTOR_AUTHENTICATION_FEATURE_FLAG,
	);
	const securityRouteAllowed =
		twoFactorEnabled &&
		(activeRoute === "account" ||
			(activeRoute === "settings" && user.roleKind === "tenantAdministrator"));
	const recordingScreenShown =
		recordingFeatureEnabled && activeRoute === "recordings";
	const showsPlaceholder =
		!adminRouteCodes.includes(activeRoute) &&
		!showsWorkSharingInbox &&
		!showsWorkList &&
		!showsManualPage &&
		!recordingScreenShown &&
		!securityRouteAllowed;
	return (
		<AppShell
			currentUser={user}
			activeRoute={activeRoute}
			onNavigate={(code) => {
				navigateTo(code);
			}}
			securityEnabled={twoFactorEnabled}
			recordingControlSlot={
				recordingFeatureEnabled ? (
					<RecordingControlContainer currentUserId={user.userId} />
				) : null
			}
		>
			{activeRoute === "users" ? (
				<UsersPageContainer currentUser={user} />
			) : null}
			{activeRoute === "organizations" ? (
				<OrganizationsPageContainer currentUser={user} />
			) : null}
			{activeRoute === "positions" ? (
				<PositionsPageContainer currentUser={user} />
			) : null}
			{activeRoute === "roles" ? (
				<RolesPageContainer currentUser={user} />
			) : null}
			{showsWorkSharingInbox ? (
				<WorkSharingRequestInboxPage
					selectedWorkSharingRequestId={activeDetailId}
					onSelectWorkSharingRequest={(workSharingRequestId) =>
						navigateTo("requests", workSharingRequestId)
					}
				/>
			) : null}
			{showsWorkList ? <WorkListPageContainer /> : null}
			{recordingScreenShown && activeDetailId === null ? (
				<RecordingListPageContainer
					onSelectRecording={(recordingId) =>
						navigateTo("recordings", recordingId)
					}
				/>
			) : null}
			{recordingScreenShown && activeDetailId !== null ? (
				<RecordingDetailPageContainer
					key={activeDetailId}
					recordingId={activeDetailId}
					onNavigateToList={() => navigateTo("recordings")}
				/>
			) : null}
			{showsManualPage ? (
				<ManualPage
					selectedManualId={activeDetailId}
					onSelectManual={(manualId) => navigateTo("manuals", manualId)}
				/>
			) : null}
			{securityRouteAllowed && activeRoute === "account" ? (
				<AccountPage />
			) : null}
			{securityRouteAllowed && activeRoute === "settings" ? (
				<SettingsPage />
			) : null}
			{showsPlaceholder ? (
				<h1 className="text-2xl font-semibold">{routeLabels[activeRoute]}</h1>
			) : null}
		</AppShell>
	);
}
