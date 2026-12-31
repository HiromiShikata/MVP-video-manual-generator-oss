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
import { ManualListPanel } from "./ManualListPanel";
import { ManualPageHeading } from "./ManualPageHeading";
import { ManualVideoPlayer } from "./ManualVideoPlayer";
import {
	ManualRequestError,
	postEditedVideo,
	postManualFeedback,
	postVideoEditInstruction,
	putManualVoiceReuseAllowed,
} from "./manualRepositoryRequests";
import {
	readRecordingDurationSeconds,
	renderManualEditedVideo,
} from "./renderManualEditedVideo";
import { useManualQuestions } from "./useManualQuestions";
import { useManualDetail, useManualSummaries } from "./useManualRepository";
import {
	useManualReadingStatus,
	useManualReadingStatuses,
} from "./useManualSkillReading";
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
	skillMapEnabled = false,
}: {
	selectedManualId?: string | null;
	onSelectManual?: (manualId: string) => void;
	skillMapEnabled?: boolean;
}) {
	const { summaries } = useManualSummaries();
	const readingStatuses = useManualReadingStatuses(skillMapEnabled);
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
	} | null>(null);
	useEffect(() => {
		if (regenerationBase === null || detail === null) return;
		if (
			detail.versions.length > regenerationBase.versionCount ||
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
	const readingState = useManualReadingStatus(
		skillMapEnabled,
		localSelectedManualId,
		latestVersion?.manualVersionNumber ?? null,
	);
	const manualQuestions = useManualQuestions(
		skillMapEnabled,
		localSelectedManualId,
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
	const onMarkRead = async () => {
		if (latestVersion === null) return;
		try {
			const readAt = await readingState.markRead(
				latestVersion.manualVersionNumber,
			);
			if (readAt !== undefined && localSelectedManualId !== null)
				readingStatuses.recordRead(
					localSelectedManualId,
					latestVersion.manualVersionNumber,
					readAt,
				);
			setActionErrorMessage(null);
		} catch (error) {
			setActionErrorMessage(messageOf(error));
		}
	};
	const onAskQuestion = async (
		stepNumber: number,
		questionText: string,
	): Promise<boolean> => {
		if (latestVersion === null) return false;
		try {
			await manualQuestions.ask({
				manualVersionNumber: latestVersion.manualVersionNumber,
				stepNumber,
				questionText,
			});
			setActionErrorMessage(null);
			return true;
		} catch (error) {
			setActionErrorMessage(messageOf(error));
			return false;
		}
	};
	const onAnswerQuestion = async (
		manualQuestionId: string,
		answerText: string,
	): Promise<boolean> => {
		try {
			await manualQuestions.answer(manualQuestionId, answerText);
			setActionErrorMessage(null);
			return true;
		} catch (error) {
			setActionErrorMessage(messageOf(error));
			return false;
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

	return (
		<div className="flex min-w-0 max-w-full flex-col gap-6">
			<ManualPageHeading
				hasNoManuals={summaries !== null && summaries.length === 0}
			/>
			{readingStatuses.errorMessage ? (
				<div role="alert" className="px-6 text-sm text-red-700">
					{readingStatuses.errorMessage}
				</div>
			) : null}
			{readingState.errorMessage ? (
				<div role="alert" className="px-6 text-sm text-red-700">
					{readingState.errorMessage}
				</div>
			) : null}
			{manualQuestions.errorMessage ? (
				<div role="alert" className="px-6 text-sm text-red-700">
					{manualQuestions.errorMessage}
				</div>
			) : null}
			<div
				className={
					skillMapEnabled
						? "grid items-start gap-6 md:grid-cols-[16rem_1fr]"
						: "grid gap-6 md:grid-cols-[16rem_1fr]"
				}
			>
				<ManualListPanel
					items={(summaries ?? []).map((summary) => {
						const status =
							readingStatuses.statuses?.find(
								(item) => item.manualId === summary.manualId,
							) ?? null;
						return {
							manualId: summary.manualId,
							workName: summary.workName,
							readingStatus: skillMapEnabled ? status : null,
						};
					})}
					onSelect={(manualId) => {
						setLocalSelectedManualId(manualId);
						onSelectManual(manualId);
						setActionErrorMessage(null);
					}}
					selectedManualId={localSelectedManualId}
					showReadingStatus={skillMapEnabled}
				/>
				{detail !== null && latestVersion !== null ? (
					<div className="relative flex flex-col gap-4">
						{regenerationBase !== null ? (
							<output className="block px-6 text-sm text-neutral-600">
								フィードバックを入れたマニュアルを作り直しています
							</output>
						) : null}
						<ManualDocumentScreen
							reading={
								skillMapEnabled
									? {
											readAt: readingState.status?.viewerReadAt ?? null,
											onMarkRead: () => {
												void onMarkRead();
											},
										}
									: undefined
							}
							stepQuestions={
								skillMapEnabled
									? {
											questions: manualQuestions.questions.filter(
												(question) =>
													question.manualVersionNumber ===
													latestVersion?.manualVersionNumber,
											),
											onAskQuestion: (stepNumber, questionText) => {
												return onAskQuestion(stepNumber, questionText);
											},
											onAnswerQuestion: (manualQuestionId, answerText) => {
												return onAnswerQuestion(manualQuestionId, answerText);
											},
										}
									: undefined
							}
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
						<ManualDocumentHeading workName={selectedSummary.workName} />
					</div>
				) : null}
				{actionErrorMessage !== null && renderStatus !== "failed" ? (
					<p className="text-sm text-red-700" role="alert">
						{actionErrorMessage}
					</p>
				) : null}
			</div>
		</div>
	);
}
