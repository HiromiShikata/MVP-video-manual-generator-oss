import { type ReactNode, useId, useState } from "react";
import { Button } from "../../../../components/ui/button";
import {
	type SkillLevel,
	skillLevels,
} from "../../../../domain/skill/SkillLevel";
import { skillLevelNames } from "../../domain/skillLevelName";

export type SkillAssessmentSummaryItem = { label: string; value: ReactNode };

export type SkillAssessmentDialogProps = {
	open: boolean;
	title: string;
	personName: string;
	organizationName: string;
	skillName: string;
	candidateLevel: SkillLevel | null;
	summary: SkillAssessmentSummaryItem[];
	submitLabel: string;
	submitting?: boolean;
	errorMessage?: string | null;
	onSubmit: (skillLevel: SkillLevel, commentText: string) => void;
	onClose: () => void;
};

export function SkillAssessmentDialog({
	open,
	title,
	personName,
	organizationName,
	skillName,
	candidateLevel,
	summary,
	submitLabel,
	submitting = false,
	errorMessage = null,
	onSubmit,
	onClose,
}: SkillAssessmentDialogProps) {
	const titleId = useId();
	const [selectedLevel, setSelectedLevel] = useState<SkillLevel | null>(
		candidateLevel,
	);
	const [commentText, setCommentText] = useState("");
	if (!open) return null;
	return (
		<div className="fixed inset-0 z-50 flex items-end justify-center bg-neutral-950/40 p-0 md:items-center md:p-6">
			<div
				role="dialog"
				aria-modal="true"
				aria-labelledby={titleId}
				className="flex max-h-full w-full flex-col gap-4 overflow-y-auto rounded-t-lg bg-white p-5 shadow-lg md:max-w-lg md:rounded-lg"
			>
				<div className="min-w-0">
					<h2 id={titleId} className="text-lg font-semibold">
						{title}
					</h2>
					<p className="text-sm text-neutral-600">
						{skillName} ・ {personName} ・ {organizationName}
					</p>
				</div>
				<dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-md bg-neutral-50 p-4 text-sm sm:grid-cols-3">
					{summary.map((item) => (
						<div key={item.label} className="flex flex-col gap-1">
							<dt className="text-neutral-600">{item.label}</dt>
							<dd className="font-semibold">{item.value}</dd>
						</div>
					))}
				</dl>
				<fieldset className="flex flex-col gap-2">
					<legend className="mb-2 text-sm font-semibold">習熟度</legend>
					{skillLevels.map((level) => (
						<label
							key={level}
							className={
								selectedLevel === level
									? "flex cursor-pointer items-center gap-3 rounded-md border border-action p-3"
									: "flex cursor-pointer items-center gap-3 rounded-md border border-neutral-200 p-3"
							}
						>
							<input
								type="radio"
								name="skill-level"
								value={level}
								checked={selectedLevel === level}
								onChange={() => setSelectedLevel(level)}
								className="size-4 accent-action"
							/>
							<span className="text-base font-semibold">
								{skillLevelNames[level]}
							</span>
						</label>
					))}
				</fieldset>
				<label className="flex flex-col gap-1 text-sm">
					<span className="font-semibold">コメント</span>
					<textarea
						value={commentText}
						onChange={(event) => setCommentText(event.target.value)}
						rows={2}
						className="rounded-md border border-neutral-300 p-2"
					/>
				</label>
				{errorMessage !== null ? (
					<p role="alert" className="text-sm text-error">
						{errorMessage}
					</p>
				) : null}
				<div className="flex justify-end gap-2">
					<Button variant="outline" onClick={onClose}>
						キャンセル
					</Button>
					<Button
						disabled={selectedLevel === null || submitting}
						onClick={() => {
							if (selectedLevel !== null) onSubmit(selectedLevel, commentText);
						}}
					>
						{submitLabel}
					</Button>
				</div>
			</div>
		</div>
	);
}
