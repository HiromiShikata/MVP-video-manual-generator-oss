import { type ReactNode, useState } from "react";
import { Button } from "../../components/ui/button";
import type { ManualDocument } from "../../domain/manual/createManualDocument";
import type { VideoEditInstruction } from "../../domain/manual/VideoEditInstruction";
import { formatRecordingTime } from "./formatRecordingTime";
import { ManualFeedbackForm } from "./ManualFeedbackForm";
import {
	ManualFeedbackHistory,
	type ManualFeedbackHistoryItem,
} from "./ManualFeedbackHistory";
import { type VideoEditDraft, VideoEditPanel } from "./VideoEditPanel";

export type ManualDocumentScreenStep = Pick<
	ManualDocument["steps"][number],
	"stepNumber" | "heading" | "instruction" | "sceneRecordingOffsetSeconds"
> & { sceneImageUrl: string | null };

export type ManualDocumentScreenProperties = {
	workName: string;
	versionNumber: number;
	prerequisites: string[];
	completionCriteria: string;
	steps: ManualDocumentScreenStep[];
	feedbackDraftText: string;
	onFeedbackDraftTextChange: (text: string) => void;
	onFeedbackSubmit: () => void;
	videoEditDraft: VideoEditDraft;
	onVideoEditDraftChange: (draft: VideoEditDraft) => void;
	recordingDurationSeconds: number | null;
	onRecordingLengthNeeded?: () => void;
	onVideoEditSubmit: (draft: VideoEditDraft) => void;
	appliedVideoEdits: VideoEditInstruction[];
	voiceReuseAllowed: boolean;
	canChangeVoiceReuse: boolean;
	onVoiceReuseChange: (voiceReuseAllowed: boolean) => void;
	feedbackHistory?: ManualFeedbackHistoryItem[];
	onNavigateToList?: () => void;
};

export function ManualDocumentHeading({
	workName,
	versionSelect = null,
	onNavigateToList,
}: {
	workName: string;
	versionSelect?: ReactNode;
	onNavigateToList?: () => void;
}) {
	return (
		<div className="flex flex-col gap-2">
			{onNavigateToList !== undefined ? (
				<nav
					aria-label="パンくず"
					className="flex flex-wrap items-center gap-2 text-sm text-neutral-500"
				>
					<button
						className="hover:underline"
						onClick={onNavigateToList}
						type="button"
					>
						マニュアル
					</button>
					<span aria-hidden="true">&gt;</span>
					<span>{workName}</span>
				</nav>
			) : (
				<p className="text-sm text-neutral-500">マニュアル</p>
			)}
			<div className="flex items-center justify-between gap-4">
				<h1 className="text-2xl font-bold">{workName}</h1>
				{versionSelect}
			</div>
		</div>
	);
}

export function ManualDocumentScreen({
	workName,
	versionNumber,
	prerequisites,
	completionCriteria,
	steps,
	feedbackDraftText,
	onFeedbackDraftTextChange,
	onFeedbackSubmit,
	videoEditDraft,
	recordingDurationSeconds,
	onRecordingLengthNeeded,
	onVideoEditDraftChange,
	onVideoEditSubmit,
	appliedVideoEdits,
	voiceReuseAllowed,
	canChangeVoiceReuse,
	onVoiceReuseChange,
	feedbackHistory = [],
	onNavigateToList,
}: ManualDocumentScreenProperties) {
	const [activeView, setActiveView] = useState<"video" | "document">(
		"document",
	);

	return (
		<div className="flex flex-col gap-6">
			<ManualDocumentHeading
				onNavigateToList={onNavigateToList}
				workName={workName}
				versionSelect={
					<select
						aria-label="版"
						defaultValue={versionNumber}
						className="rounded-md border border-neutral-200 bg-white px-3 py-1.5 text-sm"
					>
						<option value={versionNumber}>版 {versionNumber}</option>
					</select>
				}
			/>
			<div className="flex flex-wrap items-center gap-2 border-b border-neutral-200 pb-3">
				<Button
					aria-pressed={activeView === "document"}
					onClick={() => setActiveView("document")}
					variant={activeView === "document" ? "default" : "outline"}
				>
					ドキュメント
				</Button>
				<Button
					aria-pressed={activeView === "video"}
					onClick={() => setActiveView("video")}
					variant={activeView === "video" ? "default" : "outline"}
				>
					動画
				</Button>
				<button
					aria-pressed={voiceReuseAllowed}
					disabled={canChangeVoiceReuse === false}
					className={
						voiceReuseAllowed
							? "rounded-full bg-neutral-900 px-3 py-1 text-sm text-white"
							: "rounded-full bg-neutral-100 px-3 py-1 text-sm text-neutral-700"
					}
					onClick={() => onVoiceReuseChange(!voiceReuseAllowed)}
					type="button"
				>
					本人の声
				</button>
			</div>
			<div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_256px]">
				<div className="flex flex-col gap-8">
					<section className="flex flex-col gap-2 rounded-md border border-neutral-200 bg-white p-4 text-sm">
						{prerequisites.length > 0 ? (
							<>
								<h2 className="font-semibold">前提</h2>
								<ul className="list-disc pl-5">
									{prerequisites.map((prerequisite) => (
										<li key={prerequisite}>{prerequisite}</li>
									))}
								</ul>
							</>
						) : null}
						<p>
							<span className="font-semibold">完了の条件</span>
							<span className="ml-2">{completionCriteria}</span>
						</p>
					</section>
					<ol className="flex flex-col gap-8">
						{steps.map((step) => (
							<li
								className="flex flex-col gap-4 md:flex-row"
								key={step.stepNumber}
							>
								<span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-neutral-300 bg-white text-sm font-semibold">
									{step.stepNumber}
								</span>
								<div className="flex min-w-0 flex-1 flex-col gap-3">
									{step.heading === undefined || step.heading === null ? (
										<h3 className="text-base font-semibold">
											{step.instruction}
										</h3>
									) : (
										<>
											<h3 className="text-base font-bold">{step.heading}</h3>
											<p>{step.instruction}</p>
										</>
									)}
									{step.sceneImageUrl !== null ||
									step.sceneRecordingOffsetSeconds !== null ? (
										<figure className="flex flex-col gap-1">
											{step.sceneImageUrl !== null ? (
												<div className="aspect-video w-full overflow-hidden rounded-md border border-neutral-200 bg-neutral-100">
													<img
														alt={step.instruction}
														className="h-full w-full object-contain"
														src={step.sceneImageUrl}
													/>
												</div>
											) : null}
											{step.sceneRecordingOffsetSeconds !== null ? (
												<figcaption className="text-xs text-neutral-500">
													録画{" "}
													<span>
														{formatRecordingTime(
															step.sceneRecordingOffsetSeconds,
														)}
													</span>
												</figcaption>
											) : null}
										</figure>
									) : null}
								</div>
							</li>
						))}
					</ol>
				</div>
				<aside className="flex flex-col gap-8 rounded-md border border-neutral-200 bg-white p-4">
					<ManualFeedbackForm
						draftText={feedbackDraftText}
						onDraftTextChange={onFeedbackDraftTextChange}
						onSubmit={onFeedbackSubmit}
					/>
					{activeView === "video" ? (
						<VideoEditPanel
							appliedEdits={appliedVideoEdits}
							draft={videoEditDraft}
							manualVersionNumber={versionNumber}
							onDraftChange={onVideoEditDraftChange}
							onSubmit={onVideoEditSubmit}
							onRecordingLengthNeeded={onRecordingLengthNeeded}
							recordingDurationSeconds={recordingDurationSeconds}
						/>
					) : null}
					<ManualFeedbackHistory feedbacks={feedbackHistory} />
				</aside>
			</div>
		</div>
	);
}
