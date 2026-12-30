import { useId, useState } from "react";
import { Button } from "../../../../components/ui/button";
import {
	type SkillLevel,
	skillLevels,
} from "../../../../domain/skill/SkillLevel";
import { cn } from "../../../../lib/utils";
import { SkillLevelBadge } from "./SkillLevelBadge";

export type SkillAssessmentDialogProps = {
	open: boolean;
	title: string;
	personName: string;
	skillName: string;
	candidateLevel: SkillLevel | null;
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
	skillName,
	candidateLevel,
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
				<div className="flex items-start justify-between gap-3">
					<div className="min-w-0">
						<h2 id={titleId} className="text-lg font-semibold">
							{title}
						</h2>
						<p className="text-sm text-neutral-600">
							{personName} ／ {skillName}
						</p>
					</div>
					<Button variant="ghost" size="sm" onClick={onClose}>
						閉じる
					</Button>
				</div>
				<fieldset className="flex flex-col gap-2">
					<legend className="mb-2 text-sm font-semibold">段階</legend>
					{skillLevels.map((level) => (
						<label
							key={level}
							className={cn(
								"flex cursor-pointer items-center gap-3 rounded-md border p-3",
								selectedLevel === level
									? "border-action bg-neutral-100"
									: "border-neutral-200",
							)}
						>
							<input
								type="radio"
								name="skill-level"
								value={level}
								checked={selectedLevel === level}
								onChange={() => setSelectedLevel(level)}
								className="sr-only"
							/>
							<SkillLevelBadge level={level} showName />
							{candidateLevel === level ? (
								<span className="ml-auto text-sm text-neutral-600">候補</span>
							) : null}
						</label>
					))}
				</fieldset>
				<label className="flex flex-col gap-1 text-sm">
					<span className="font-semibold">メモ</span>
					<textarea
						value={commentText}
						onChange={(event) => setCommentText(event.target.value)}
						rows={3}
						className="rounded-md border border-neutral-300 p-2"
					/>
				</label>
				{errorMessage !== null ? (
					<p role="alert" className="text-sm text-error">
						{errorMessage}
					</p>
				) : null}
				<div className="flex justify-end gap-2">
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
