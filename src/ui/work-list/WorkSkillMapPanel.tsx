import { useState } from "react";
import { Button } from "../../components/ui/button";
import type { SkillSummaryValue } from "../skill/skillRequests";

export type WorkSkillMapTarget =
	{ kind: "existing"; skillId: string } | { kind: "new"; skillName: string };

export type WorkSkillMapPanelProperties = {
	selectedWorkCount: number;
	skills: SkillSummaryValue[];
	errorMessage?: string | null;
	onSubmit: (target: WorkSkillMapTarget) => void;
};

const newSkillChoice = "new";

export function WorkSkillMapPanel({
	selectedWorkCount,
	skills,
	errorMessage = null,
	onSubmit,
}: WorkSkillMapPanelProperties) {
	const [open, setOpen] = useState(false);
	const [choice, setChoice] = useState("");
	const [newSkillName, setNewSkillName] = useState("");
	const target: WorkSkillMapTarget | null =
		choice === newSkillChoice
			? newSkillName.trim() === ""
				? null
				: { kind: "new", skillName: newSkillName.trim() }
			: choice === ""
				? null
				: { kind: "existing", skillId: choice };
	return (
		<div className="flex flex-col gap-3">
			{errorMessage !== null ? <div role="alert">{errorMessage}</div> : null}
			<div className="flex justify-end">
				<Button
					disabled={selectedWorkCount === 0}
					onClick={() => setOpen((current) => !current)}
					type="button"
				>
					スキルマップに追加
				</Button>
			</div>
			{open ? (
				<div className="flex flex-wrap items-end gap-3 rounded-md border border-neutral-200 bg-white p-4 text-sm">
					<label className="flex flex-col gap-1">
						<span className="text-neutral-600">スキル</span>
						<select
							aria-label="スキル"
							className="rounded-md border border-neutral-200 bg-white px-3 py-1.5"
							onChange={(event) => setChoice(event.target.value)}
							value={choice}
						>
							<option value="">選ぶ</option>
							{skills.map((skill) => (
								<option key={skill.skillId} value={skill.skillId}>
									{skill.skillName}
								</option>
							))}
							<option value={newSkillChoice}>新しいスキル</option>
						</select>
					</label>
					{choice === newSkillChoice ? (
						<label className="flex flex-col gap-1">
							<span className="text-neutral-600">スキル名</span>
							<input
								aria-label="スキル名"
								className="rounded-md border border-neutral-200 bg-white px-3 py-1.5"
								onChange={(event) => setNewSkillName(event.target.value)}
								value={newSkillName}
							/>
						</label>
					) : null}
					<Button
						disabled={target === null || selectedWorkCount === 0}
						onClick={() => {
							if (target === null) return;
							onSubmit(target);
							setOpen(false);
							setChoice("");
							setNewSkillName("");
						}}
						type="button"
					>
						追加
					</Button>
				</div>
			) : null}
		</div>
	);
}
