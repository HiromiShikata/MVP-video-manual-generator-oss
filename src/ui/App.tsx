import { useEffect, useState } from "react";
import {
	BRAND_FEATURE_FLAG,
	BULK_UPLOAD_FEATURE_FLAG,
	EMPTY_STATE_FEATURE_FLAG,
	MANUAL_FEATURE_FLAG,
	RECORDING_FEATURE_FLAG,
	SETTINGS_FEATURE_FLAG,
	SKILL_MAP_FEATURE_FLAG,
	USER_EDIT_FEATURE_FLAG,
	WORK_LIST_FEATURE_FLAG,
	WORK_NOTE_FEATURE_FLAG,
	WORK_SHARING_FEATURE_FLAG,
} from "../featureFlags";
import { apiFetch } from "./app/apiFetch";
import { useAppRoute } from "./app/useAppRoute";
import { useCurrentUser } from "./app/useCurrentUser";
import { AppShell } from "./app-shell/AppShell";
import {
	adminRouteCodes,
	type RouteCode,
	routeLabels,
	skillRouteCodes,
} from "./app-shell/routes";
import { productNameFor } from "./brand/brand";
import { useBrandTheme } from "./brand/useBrandTheme";
import type { CurrentUser } from "./currentUser";
import { EmptyStateFlagProvider } from "./EmptyListLine";
import { InquiriesScreen } from "./inquiries";
import { LoginPage } from "./login/LoginPage";
import { ManualPage } from "./manual";
import { ManualDraftScreen } from "./manual-drafts";
import { ManualUsagePanelContainer } from "./manual-usages";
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
import { WorkNotesScreen } from "./work-notes";
import { WorkSharingRequestInboxPage } from "./work-sharing-inbox";

const workNoteRouteCodes: readonly RouteCode[] = ["workNotes", "manualDrafts"];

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
	const workNotesFeatureEnabled =
		enabledFeatureFlags.includes(WORK_NOTE_FEATURE_FLAG) &&
		user?.permissionCodes.includes("shareKnowledge") === true;
	useEffect(() => {
		if (
			!loaded ||
			user === null ||
			loadedFeatureFlags === null ||
			!workNoteRouteCodes.includes(activeRoute) ||
			workNotesFeatureEnabled
		)
			return;
		navigateTo("requests", null, { replace: true });
	}, [
		activeRoute,
		loaded,
		loadedFeatureFlags,
		navigateTo,
		user,
		workNotesFeatureEnabled,
	]);
	const inquiriesFeatureEnabled = enabledFeatureFlags.includes(
		WORK_NOTE_FEATURE_FLAG,
	);
	useEffect(() => {
		if (
			!loaded ||
			user === null ||
			loadedFeatureFlags === null ||
			activeRoute !== "inquiries" ||
			inquiriesFeatureEnabled
		)
			return;
		navigateTo("requests", null, { replace: true });
	}, [
		activeRoute,
		inquiriesFeatureEnabled,
		loaded,
		loadedFeatureFlags,
		navigateTo,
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
		!recordingScreenShown &&
		!workNoteRouteCodes.includes(activeRoute) &&
		activeRoute !== "inquiries";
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
				onNavigate={(code, detailId) => {
					navigateTo(code, detailId);
				}}
				recordingControlSlot={
					recordingFeatureEnabled ? (
						<RecordingControlContainer currentUserId={user.userId} />
					) : null
				}
				settingsEnabled={settingsEnabled}
				workNotesEnabled={workNotesFeatureEnabled}
				inquiriesEnabled={inquiriesFeatureEnabled}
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
				{activeRoute === "workNotes" && workNotesFeatureEnabled ? (
					<WorkNotesScreen detailId={activeDetailId} />
				) : null}
				{activeRoute === "manualDrafts" &&
				workNotesFeatureEnabled &&
				activeDetailId !== null ? (
					<ManualDraftScreen manualDraftId={activeDetailId} />
				) : null}
				{activeRoute === "inquiries" && inquiriesFeatureEnabled ? (
					<InquiriesScreen detailId={activeDetailId} currentUser={user} />
				) : null}
				{showsManualPage ? (
					<ManualPage
						selectedManualId={activeDetailId}
						onSelectManual={(manualId) => navigateTo("manuals", manualId)}
					/>
				) : null}
				{showsManualPage &&
				enabledFeatureFlags.includes(WORK_NOTE_FEATURE_FLAG) &&
				activeDetailId !== null ? (
					<ManualUsagePanelContainer
						key={activeDetailId}
						manualId={activeDetailId}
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
