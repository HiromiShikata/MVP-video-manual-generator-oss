import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "../app/apiFetch";
import {
	actionFailedMessage,
	userFacingErrorMessage,
} from "../app/userFacingErrorMessage";
import {
	EditedVideoRenderPanel,
	type EditedVideoRenderStatus,
} from "./EditedVideoRenderPanel";
import {
	ManualDocumentHeading,
	ManualDocumentScreen,
} from "./ManualDocumentScreen";
import { ManualCreationFailureList, ManualListPanel } from "./ManualListPanel";
import { ManualPageHeading } from "./ManualPageHeading";
import { ManualRegenerationFailureNotice } from "./ManualRegenerationFailureNotice";
import { ManualVideoPlayer } from "./ManualVideoPlayer";
import { manualCreationFailureMessage } from "./manualCreationFailureMessage";
import {
	ManualRequestError,
	postEditedVideo,
	postManualFeedback,
	postManualGenerate,
	postVideoEditInstruction,
	putManualVoiceReuseAllowed,
} from "./manualRepositoryRequests";
import {
	readRecordingDurationSeconds,
	renderManualEditedVideo,
} from "./renderManualEditedVideo";
import {
	useManualCreationFailures,
	useManualDetail,
	useManualSummaries,
} from "./useManualRepository";
import type { VideoEditDraft } from "./VideoEditPanel";

const initialVideoEditDraft: VideoEditDraft = {
	editAction: "cut",
	startOffsetSeconds: 0,
	endOffsetSeconds: 0,
};

const messageOf = (error: unknown): string => {
	if (
		error instanceof ManualRequestError &&
		error.reason === "dailyLimitReached"
	)
		return "1日の操作の上限に達しました";
	return userFacingErrorMessage(error, actionFailedMessage);
};

export function ManualPage({
	selectedManualId = null,
	onSelectManual = () => {},
	onNavigateToList = () => {},
	creationFailureEnabled = false,
	stepScenesEnabled = false,
}: {
	selectedManualId?: string | null;
	onSelectManual?: (manualId: string) => void;
	onNavigateToList?: () => void;
	creationFailureEnabled?: boolean;
	stepScenesEnabled?: boolean;
}) {
	const { summaries, reload: reloadSummaries } = useManualSummaries();
	const {
		failures,
		errorMessage: failuresErrorMessage,
		reload: reloadFailures,
	} = useManualCreationFailures(creationFailureEnabled);
	const [generatingWorkIds, setGeneratingWorkIds] = useState<string[]>([]);
	const [localSelectedManualId, setLocalSelectedManualId] =
		useState(selectedManualId);
	useEffect(() => {
		setLocalSelectedManualId(selectedManualId);
	}, [selectedManualId]);
	const { detail, reload, updateVoiceReuseAllowed } = useManualDetail(
		localSelectedManualId,
	);
	const [regenerationBase, setRegenerationBase] = useState<{
		versionCount: number;
		remainingReloads: number;
		regenerationFailedAt: string | null;
	} | null>(null);
	useEffect(() => {
		if (regenerationBase === null || detail === null) return;
		if (
			detail.versions.length > regenerationBase.versionCount ||
			((detail.regenerationFailedAt ?? null) !== null &&
				(detail.regenerationFailedAt ?? null) !==
					regenerationBase.regenerationFailedAt) ||
			regenerationBase.remainingReloads === 0
		) {
			setRegenerationBase(null);
			return;
		}
		const timer = setTimeout(() => {
			reload();
			setRegenerationBase((current) =>
				current === null
					? null
					: {
							...current,
							remainingReloads: current.remainingReloads - 1,
						},
			);
		}, 5000);
		return () => clearTimeout(timer);
	}, [regenerationBase, detail, reload]);
	const [feedbackDraftText, setFeedbackDraftText] = useState("");
	const [videoEditDraft, setVideoEditDraft] = useState(initialVideoEditDraft);
	const [actionErrorMessage, setActionErrorMessage] = useState<string | null>(
		null,
	);
	const [renderStatus, setRenderStatus] =
		useState<EditedVideoRenderStatus>("idle");
	const videoRef = useRef<HTMLVideoElement>(null);
	const canvasRef = useRef<HTMLCanvasElement>(null);

	const latestVersion =
		detail === null || detail.versions.length === 0
			? null
			: detail.versions.reduce((latest, version) =>
					version.manualVersionNumber > latest.manualVersionNumber
						? version
						: latest,
				);
	const latestVideoVersion =
		detail === null
			? null
			: detail.versions
					.filter((version) => version.artifactKinds.includes("video"))
					.reduce<(typeof detail.versions)[number] | null>(
						(latest, version) =>
							latest === null ||
							version.manualVersionNumber > latest.manualVersionNumber
								? version
								: latest,
						null,
					);
	const selectedSummary = summaries?.find(
		(summary) => summary.manualId === localSelectedManualId,
	);
	const sourceRecordingId = detail?.sourceRecordingIds[0] ?? null;
	const [recordingLength, setRecordingLength] = useState<{
		recordingId: string;
		durationSeconds: number;
	} | null>(null);
	const requestedRecordingIdRef = useRef<string | null>(null);
	const recordingDurationSeconds =
		sourceRecordingId !== null &&
		recordingLength?.recordingId === sourceRecordingId
			? recordingLength.durationSeconds
			: null;
	const onRecordingLengthNeeded = useCallback(() => {
		if (sourceRecordingId === null) return;
		if (recordingDurationSeconds !== null) return;
		if (requestedRecordingIdRef.current === sourceRecordingId) return;
		requestedRecordingIdRef.current = sourceRecordingId;
		readRecordingDurationSeconds(
			`/api/recordings/${encodeURIComponent(sourceRecordingId)}/video`,
		)
			.then((durationSeconds) =>
				setRecordingLength({
					recordingId: sourceRecordingId,
					durationSeconds,
				}),
			)
			.catch((error: unknown) => {
				requestedRecordingIdRef.current = null;
				setActionErrorMessage(messageOf(error));
			});
	}, [recordingDurationSeconds, sourceRecordingId]);
	useEffect(() => {
		if (detail === null || sourceRecordingId === null) return;
		if (recordingDurationSeconds !== null) return;
		onRecordingLengthNeeded();
	}, [
		detail,
		onRecordingLengthNeeded,
		recordingDurationSeconds,
		sourceRecordingId,
	]);

	const onFeedbackSubmit = async () => {
		if (detail === null || latestVersion === null) return;
		try {
			await postManualFeedback(apiFetch, {
				manualId: detail.manualId,
				manualVersionNumber: latestVersion.manualVersionNumber,
				feedbackText: feedbackDraftText,
			});
			setFeedbackDraftText("");
			setActionErrorMessage(null);
			if (detail !== null)
				setRegenerationBase({
					versionCount: detail.versions.length,
					remainingReloads: 60,
					regenerationFailedAt: detail.regenerationFailedAt ?? null,
				});
			reload();
		} catch (error) {
			setActionErrorMessage(messageOf(error));
		}
	};

	const onVideoEditSubmit = async (draft: VideoEditDraft) => {
		if (detail === null || latestVersion === null) return;
		try {
			await postVideoEditInstruction(apiFetch, {
				manualId: detail.manualId,
				manualVersionNumber: latestVersion.manualVersionNumber,
				...draft,
			});
			setVideoEditDraft(draft);
			setActionErrorMessage(null);
			reload();
		} catch (error) {
			setActionErrorMessage(messageOf(error));
		}
	};
	const onVoiceReuseChange = async (voiceReuseAllowed: boolean) => {
		if (detail === null) return;
		try {
			const updatedVoiceReuse = await putManualVoiceReuseAllowed(apiFetch, {
				manualId: detail.manualId,
				voiceReuseAllowed,
			});
			updateVoiceReuseAllowed(updatedVoiceReuse.voiceReuseAllowed);
			setActionErrorMessage(null);
			reload();
		} catch (error) {
			setActionErrorMessage(messageOf(error));
		}
	};

	const onRender = async () => {
		const video = videoRef.current;
		const canvas = canvasRef.current;
		if (detail === null || latestVersion === null || sourceRecordingId === null)
			return;
		if (video === null || canvas === null) return;
		setRenderStatus("rendering");
		try {
			const webm = await renderManualEditedVideo({
				video,
				canvas,
				recordingVideoUrl: `/api/recordings/${encodeURIComponent(sourceRecordingId)}/video`,
				instructions: detail.videoEditInstructions,
				includeAudio: detail.voiceReuseAllowed,
			});
			setRenderStatus("saving");
			await postEditedVideo(apiFetch, {
				manualId: detail.manualId,
				sourceManualVersionNumber: latestVersion.manualVersionNumber,
				webm,
				voiceIncluded: detail.voiceReuseAllowed,
			});
			setRenderStatus("idle");
			reload();
		} catch (error) {
			setRenderStatus("failed");
			setActionErrorMessage(messageOf(error));
		}
	};

	const onRetryCreation = async (workId: string) => {
		setGeneratingWorkIds((current) => [...current, workId]);
		setActionErrorMessage(null);
		try {
			await postManualGenerate(apiFetch, workId);
		} catch (error) {
			if (
				!(error instanceof ManualRequestError) ||
				![409, 422, 429].includes(error.status)
			)
				setActionErrorMessage(messageOf(error));
		}
		try {
			await Promise.all([reloadSummaries(), reloadFailures()]);
		} catch (error) {
			setActionErrorMessage(messageOf(error));
		}
		setGeneratingWorkIds((current) => current.filter((id) => id !== workId));
	};

	const alertMessage = actionErrorMessage ?? failuresErrorMessage;
	const listShown = localSelectedManualId === null;
	const failedItems = (failures ?? []).map((failure) => ({
		workId: failure.workId,
		workName: failure.workName,
		message: manualCreationFailureMessage(failure.reason),
		generating: generatingWorkIds.includes(failure.workId),
	}));

	return (
		<div className="flex min-w-0 max-w-full flex-col gap-6">
			{listShown ? (
				<ManualPageHeading
					hasNoManuals={
						summaries !== null &&
						summaries.length === 0 &&
						(!creationFailureEnabled || failures?.length === 0)
					}
				/>
			) : null}
			<div
				className={
					listShown
						? "grid gap-6 md:grid-cols-[16rem_1fr]"
						: "flex flex-col gap-6"
				}
			>
				{listShown ? (
					<ManualListPanel
						failedItems={failedItems}
						onRetry={onRetryCreation}
						items={(summaries ?? []).map((summary) => ({
							manualId: summary.manualId,
							workName: summary.workName,
						}))}
						onSelect={(manualId) => {
							setLocalSelectedManualId(manualId);
							onSelectManual(manualId);
							setActionErrorMessage(null);
						}}
						selectedManualId={localSelectedManualId}
					/>
				) : failedItems.length > 0 ? (
					<div className="flex flex-col gap-2">
						<ManualCreationFailureList
							failedItems={failedItems}
							onRetry={onRetryCreation}
						/>
					</div>
				) : null}
				{detail !== null && latestVersion !== null ? (
					<div className="relative flex flex-col gap-4">
						{(detail.regenerationFailedAt ?? null) !== null &&
						(regenerationBase === null ||
							(detail.regenerationFailedAt ?? null) !==
								regenerationBase.regenerationFailedAt) ? (
							<ManualRegenerationFailureNotice />
						) : null}
						{regenerationBase !== null ? (
							<output className="block px-6 text-sm text-neutral-600">
								フィードバックを入れたマニュアルを作り直しています
							</output>
						) : null}
						<ManualDocumentScreen
							onNavigateToList={() => {
								setLocalSelectedManualId(null);
								onNavigateToList();
							}}
							feedbackHistory={detail.versions.flatMap((version) =>
								version.feedbacks.map((feedback) => ({
									manualVersionNumber: version.manualVersionNumber,
									submittedAt: feedback.submittedAt,
									feedbackText: feedback.feedbackText,
								})),
							)}
							appliedVideoEdits={detail.videoEditInstructions}
							completionCriteria={detail.document?.completionCriteria ?? ""}
							feedbackDraftText={feedbackDraftText}
							onFeedbackDraftTextChange={setFeedbackDraftText}
							onFeedbackSubmit={onFeedbackSubmit}
							onVideoEditDraftChange={setVideoEditDraft}
							onRecordingLengthNeeded={onRecordingLengthNeeded}
							onVideoEditSubmit={onVideoEditSubmit}
							onVoiceReuseChange={onVoiceReuseChange}
							voiceReuseAllowed={detail.voiceReuseAllowed}
							canChangeVoiceReuse={detail.canChangeVoiceReuse}
							recordingDurationSeconds={recordingDurationSeconds}
							prerequisites={detail.document?.prerequisites ?? []}
							steps={(detail.document?.steps ?? []).map((step) => ({
								stepNumber: step.stepNumber,
								heading: stepScenesEnabled ? (step.heading ?? null) : null,
								instruction: step.instruction,
								sceneRecordingOffsetSeconds: step.sceneRecordingOffsetSeconds,
								sceneImageUrl: step.sceneImageUrl ?? null,
							}))}
							versionNumber={latestVersion.manualVersionNumber}
							videoEditDraft={videoEditDraft}
							workName={selectedSummary?.workName ?? ""}
						/>
						<ManualVideoPlayer
							src={
								latestVideoVersion === null
									? null
									: `/api/manuals/${encodeURIComponent(detail.manualId)}/versions/${latestVideoVersion.manualVersionNumber}/video`
							}
						/>
						<EditedVideoRenderPanel
							canRender={
								sourceRecordingId !== null &&
								detail.videoEditInstructions.length > 0
							}
							errorMessage={actionErrorMessage}
							onRender={onRender}
							status={renderStatus}
						/>
						<div
							aria-hidden="true"
							className="pointer-events-none absolute h-px w-px overflow-hidden opacity-0"
						>
							<video playsInline ref={videoRef}>
								<track kind="captions" />
							</video>
							<canvas ref={canvasRef} />
						</div>
					</div>
				) : selectedSummary !== undefined ? (
					<div className="flex flex-col gap-6 p-6">
						<ManualDocumentHeading
							onNavigateToList={() => {
								setLocalSelectedManualId(null);
								onNavigateToList();
							}}
							workName={selectedSummary.workName}
						/>
					</div>
				) : null}
				{alertMessage !== null && renderStatus !== "failed" ? (
					<p className="text-sm text-red-700" role="alert">
						{alertMessage}
					</p>
				) : null}
			</div>
		</div>
	);
}
