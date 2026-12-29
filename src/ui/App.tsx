import { useEffect, useState } from "react";
import {
	MANUAL_FEATURE_FLAG,
	PASSWORD_RESET_FEATURE_FLAG,
	RECORDING_FEATURE_FLAG,
	WORK_LIST_FEATURE_FLAG,
	WORK_SHARING_FEATURE_FLAG,
} from "../featureFlags";
import { AppShell } from "./app-shell/AppShell";
import { adminRouteCodes, routeLabels } from "./app-shell/routes";
import { useAppRoute } from "./app/useAppRoute";
import { useCurrentUser } from "./app/useCurrentUser";
import type { CurrentUser } from "./currentUser";
import { LoginPage } from "./login/LoginPage";
import { ManualPage } from "./manual";
import { OrganizationsPageContainer } from "./organizations/OrganizationsPageContainer";
import { PasswordResetConfirmPage } from "./passwordReset/PasswordResetConfirmPage";
import { PasswordResetRequestPage } from "./passwordReset/PasswordResetRequestPage";
import { PositionsPageContainer } from "./positions/PositionsPageContainer";
import { RecordingControlContainer } from "./recording/RecordingControlContainer";
import { RecordingDetailPageContainer } from "./recording/RecordingDetailPageContainer";
import { RecordingListPageContainer } from "./recording/RecordingListPageContainer";
import { RolesPageContainer } from "./roles/RolesPageContainer";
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
		if (
			workSharingEnabled !== undefined ||
			manualEnabled !== undefined ||
			recordingEnabled !== undefined
		)
			return;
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
	}, [manualEnabled, recordingEnabled, workSharingEnabled]);
	if (!loaded) return null;
	const enabledFeatureFlags = loadedFeatureFlags ?? [];
	const passwordResetEnabled = enabledFeatureFlags.includes(
		PASSWORD_RESET_FEATURE_FLAG,
	);
	if (passwordResetEnabled && window.location.pathname === "/password-reset")
		return <PasswordResetRequestPage />;
	if (
		passwordResetEnabled &&
		window.location.pathname === "/password-reset/confirm"
	)
		return <PasswordResetConfirmPage />;
	if (user === null)
		return (
			<LoginPage
				onLoggedIn={setUser}
				enabledFeatureFlags={enabledFeatureFlags}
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
	const recordingScreenShown =
		recordingFeatureEnabled && activeRoute === "recordings";
	const showsPlaceholder =
		!adminRouteCodes.includes(activeRoute) &&
		!showsWorkSharingInbox &&
		!showsWorkList &&
		!showsManualPage &&
		!recordingScreenShown;
	return (
		<AppShell
			currentUser={user}
			activeRoute={activeRoute}
			onNavigate={(code) => {
				navigateTo(code);
			}}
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
			{showsPlaceholder ? (
				<h1 className="text-2xl font-semibold">{routeLabels[activeRoute]}</h1>
			) : null}
		</AppShell>
	);
}
