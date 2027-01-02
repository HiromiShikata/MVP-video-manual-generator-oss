import { useEffect, useState } from "react";
import {
	BRAND_FEATURE_FLAG,
	BULK_UPLOAD_FEATURE_FLAG,
	EMPTY_STATE_FEATURE_FLAG,
	MANUAL_FEATURE_FLAG,
	MANUAL_REGENERATION_FAILURE_FEATURE_FLAG,
	MANUAL_STEP_SCENES_FEATURE_FLAG,
	RECORDING_FEATURE_FLAG,
	RECORDING_PLAYER_FEATURE_FLAG,
	SETTINGS_FEATURE_FLAG,
	SKILL_MAP_FEATURE_FLAG,
	USER_EDIT_FEATURE_FLAG,
	WORK_LIST_FEATURE_FLAG,
	WORK_SHARING_FEATURE_FLAG,
} from "../featureFlags";
import { apiFetch } from "./app/apiFetch";
import { useAppRoute } from "./app/useAppRoute";
import { useCurrentUser } from "./app/useCurrentUser";
import { AppShell } from "./app-shell/AppShell";
import {
	adminRouteCodes,
	routeLabels,
	skillRouteCodes,
} from "./app-shell/routes";
import { productNameFor } from "./brand/brand";
import { useBrandTheme } from "./brand/useBrandTheme";
import type { CurrentUser } from "./currentUser";
import { EmptyStateFlagProvider } from "./EmptyListLine";
import { LoginPage } from "./login/LoginPage";
import { ManualPage } from "./manual";
import { OrganizationsPageContainer } from "./organizations/OrganizationsPageContainer";
import { PositionsPageContainer } from "./positions/PositionsPageContainer";
import { RecordingControlContainer } from "./recording/RecordingControlContainer";
import { RecordingDetailPageContainer } from "./recording/RecordingDetailPageContainer";
import { RecordingListPageContainer } from "./recording/RecordingListPageContainer";
import { RolesPageContainer } from "./roles/RolesPageContainer";
import { SettingsPageContainer } from "./settings";
import { SkillDetailScreen } from "./skill-detail";
import { SkillMapScreen } from "./skill-map";
import { useSkillMapTheme } from "./skill-map/useSkillMapTheme";
import { UserSkillsScreen } from "./user-skills";
import { UsersPageContainer } from "./users/UsersPageContainer";
import { WorkListPageContainer } from "./work-list/WorkListPageContainer";
import { WorkSharingRequestInboxPage } from "./work-sharing-inbox";
import { loadUnhandledWorkSharingRequestCount } from "./work-sharing-inbox/adapter/repository/unhandledWorkSharingRequestCount";

export function App({
	initialUser = null,
	workSharingEnabled,
	manualEnabled,
	recordingEnabled,
	skillMapEnabled,
	bulkUploadEnabled,
}: {
	initialUser?: CurrentUser | null;
	workSharingEnabled?: boolean;
	manualEnabled?: boolean;
	recordingEnabled?: boolean;
	skillMapEnabled?: boolean;
	bulkUploadEnabled?: boolean;
}) {
	const { user, setUser, loaded } = useCurrentUser(initialUser);
	const { activeRoute, activeDetailId, navigateTo } = useAppRoute();
	const [unhandledRequestCount, setUnhandledRequestCount] = useState(0);
	const [loadedFeatureFlags, setLoadedFeatureFlags] = useState<
		readonly string[] | null
	>(null);
	useEffect(() => {
		if (
			workSharingEnabled !== undefined ||
			manualEnabled !== undefined ||
			recordingEnabled !== undefined ||
			bulkUploadEnabled !== undefined
		)
			return;
		let active = true;
		const loadFeatureFlags = async () => {
			try {
				const response = await apiFetch("/api/feature-flags");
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
	}, [bulkUploadEnabled, manualEnabled, recordingEnabled, workSharingEnabled]);
	const enabledFeatureFlags = loadedFeatureFlags ?? [];
	const brandEnabled = enabledFeatureFlags.includes(BRAND_FEATURE_FLAG);
	const workSharingFeatureEnabled =
		workSharingEnabled ??
		enabledFeatureFlags.includes(WORK_SHARING_FEATURE_FLAG);
	useEffect(() => {
		if (!loaded || user === null || !workSharingFeatureEnabled) return;
		let active = true;
		void loadUnhandledWorkSharingRequestCount().then((count) => {
			if (active && count !== null) setUnhandledRequestCount(count);
		});
		return () => {
			active = false;
		};
	}, [loaded, user, workSharingFeatureEnabled]);
	useBrandTheme(brandEnabled);
	const skillMapFeatureEnabled =
		skillMapEnabled ?? enabledFeatureFlags.includes(SKILL_MAP_FEATURE_FLAG);
	useSkillMapTheme(skillMapFeatureEnabled && brandEnabled);
	const featureFlagsKnown =
		skillMapEnabled !== undefined || loadedFeatureFlags !== null;
	useEffect(() => {
		if (
			featureFlagsKnown &&
			!skillMapFeatureEnabled &&
			skillRouteCodes.includes(activeRoute)
		)
			navigateTo("requests", null, { replace: true });
	}, [activeRoute, featureFlagsKnown, skillMapFeatureEnabled, navigateTo]);
	const settingsEnabled = enabledFeatureFlags.includes(SETTINGS_FEATURE_FLAG);
	useEffect(() => {
		if (
			!loaded ||
			user === null ||
			loadedFeatureFlags === null ||
			activeRoute !== "settings" ||
			settingsEnabled
		)
			return;
		navigateTo("requests");
	}, [
		activeRoute,
		loaded,
		loadedFeatureFlags,
		navigateTo,
		settingsEnabled,
		user,
	]);
	if (!loaded) return null;
	if (user === null)
		return (
			<LoginPage
				onLoggedIn={setUser}
				productName={productNameFor(brandEnabled)}
			/>
		);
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
	const bulkUploadFeatureEnabled =
		bulkUploadEnabled ?? enabledFeatureFlags.includes(BULK_UPLOAD_FEATURE_FLAG);
	const recordingScreenShown =
		recordingFeatureEnabled && activeRoute === "recordings";
	const skillMapListShown =
		skillMapFeatureEnabled &&
		activeRoute === "skills" &&
		activeDetailId === null;
	const skillDetailShown =
		skillMapFeatureEnabled &&
		activeRoute === "skills" &&
		activeDetailId !== null;
	const userSkillsShown =
		skillMapFeatureEnabled && activeRoute === "userSkills";
	const settingsScreenShown = settingsEnabled && activeRoute === "settings";
	const showsPlaceholder =
		!adminRouteCodes.includes(activeRoute) &&
		!skillRouteCodes.includes(activeRoute) &&
		activeRoute !== "settings" &&
		!showsWorkSharingInbox &&
		!showsWorkList &&
		!showsManualPage &&
		!recordingScreenShown;
	const showsAnyPage = settingsScreenShown;
	return (
		<EmptyStateFlagProvider
			enabled={enabledFeatureFlags.includes(EMPTY_STATE_FEATURE_FLAG)}
		>
			<AppShell
				currentUser={user}
				activeRoute={activeRoute}
				productName={productNameFor(brandEnabled)}
				activeDetailId={activeDetailId}
				skillMapEnabled={skillMapFeatureEnabled}
				unhandledRequestCount={unhandledRequestCount}
				onNavigate={(code, detailId) => {
					navigateTo(code, detailId);
				}}
				recordingControlSlot={
					recordingFeatureEnabled ? (
						<RecordingControlContainer
							currentUserId={user.userId}
							stepScenesEnabled={enabledFeatureFlags.includes(
								MANUAL_STEP_SCENES_FEATURE_FLAG,
							)}
						/>
					) : null
				}
				settingsEnabled={settingsEnabled}
			>
				{activeRoute === "users" ? (
					<UsersPageContainer
						currentUser={user}
						userEditEnabled={enabledFeatureFlags.includes(
							USER_EDIT_FEATURE_FLAG,
						)}
						bulkUploadEnabled={bulkUploadFeatureEnabled}
					/>
				) : null}
				{activeRoute === "organizations" ? (
					<OrganizationsPageContainer
						currentUser={user}
						bulkUploadEnabled={bulkUploadFeatureEnabled}
					/>
				) : null}
				{activeRoute === "positions" ? (
					<PositionsPageContainer
						currentUser={user}
						bulkUploadEnabled={bulkUploadFeatureEnabled}
					/>
				) : null}
				{activeRoute === "roles" ? (
					<RolesPageContainer currentUser={user} />
				) : null}
				{settingsScreenShown ? (
					<SettingsPageContainer onUserUpdated={setUser} />
				) : null}
				{showsWorkSharingInbox ? (
					<WorkSharingRequestInboxPage
						selectedWorkSharingRequestId={activeDetailId}
						onSelectWorkSharingRequest={(workSharingRequestId) =>
							navigateTo("requests", workSharingRequestId)
						}
						dateDisplayZone={skillMapFeatureEnabled ? "device" : "utc"}
						workNameTitles={skillMapFeatureEnabled}
						onUnhandledRequestCountChange={setUnhandledRequestCount}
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
						recordingPlayerEnabled={enabledFeatureFlags.includes(
							RECORDING_PLAYER_FEATURE_FLAG,
						)}
						onNavigateToList={() => navigateTo("recordings")}
					/>
				) : null}
				{showsManualPage ? (
					<ManualPage
						creationFailureEnabled={enabledFeatureFlags.includes(
							MANUAL_REGENERATION_FAILURE_FEATURE_FLAG,
						)}
						selectedManualId={activeDetailId}
						onSelectManual={(manualId) => navigateTo("manuals", manualId)}
						stepScenesEnabled={enabledFeatureFlags.includes(
							MANUAL_STEP_SCENES_FEATURE_FLAG,
						)}
					/>
				) : null}
				{skillMapListShown ? (
					<SkillMapScreen
						onSelectSkill={(skillId) => navigateTo("skills", skillId)}
					/>
				) : null}
				{skillDetailShown && activeDetailId !== null ? (
					<SkillDetailScreen key={activeDetailId} skillId={activeDetailId} />
				) : null}
				{userSkillsShown && activeDetailId !== null ? (
					<UserSkillsScreen key={activeDetailId} userId={activeDetailId} />
				) : null}
				{showsPlaceholder && !showsAnyPage ? (
					<h1 className="text-2xl font-semibold">{routeLabels[activeRoute]}</h1>
				) : null}
			</AppShell>
		</EmptyStateFlagProvider>
	);
}
