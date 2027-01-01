import { useState } from "react";
import { Button } from "../../components/ui/button";
import type { SkillSummaryValue } from "../skill/skillRequests";

export type WorkSkillMapTarget =
	| { kind: "existing"; skillId: string; skillName: string }
	| { kind: "new"; skillName: string };

export type WorkSkillMapOrganizationOption = {
	organizationId: string;
	organizationName: string;
};

export type WorkSkillMapPanelProperties = {
	selectedWorkCount: number;
	skills: SkillSummaryValue[];
	organizations: WorkSkillMapOrganizationOption[];
	defaultOrganizationIds: string[];
	errorMessage?: string | null;
	onSubmit: (target: WorkSkillMapTarget, organizationIds: string[]) => void;
};

const newSkillChoice = "new";

export function WorkSkillMapPanel({
	selectedWorkCount,
	skills,
	organizations,
	defaultOrganizationIds,
	errorMessage = null,
	onSubmit,
}: WorkSkillMapPanelProperties) {
	const [open, setOpen] = useState(false);
	const [choice, setChoice] = useState("");
	const [newSkillName, setNewSkillName] = useState("");
	const [editedOrganizationIds, setEditedOrganizationIds] = useState<
		string[] | null
	>(null);
	const organizationIds =
		editedOrganizationIds ??
		defaultOrganizationIds.filter((organizationId) =>
			organizations.some(
				(organization) => organization.organizationId === organizationId,
			),
		);
	const target: WorkSkillMapTarget | null =
		choice === newSkillChoice
			? newSkillName.trim() === ""
				? null
				: { kind: "new", skillName: newSkillName.trim() }
			: choice === ""
				? null
				: (() => {
						const selectedSkill = skills.find(
							(skill) => skill.skillId === choice,
						);
						return selectedSkill === undefined
							? null
							: {
									kind: "existing",
									skillId: selectedSkill.skillId,
									skillName: selectedSkill.skillName,
								};
					})();
	const toggleOrganization = (organizationId: string) =>
		setEditedOrganizationIds(
			organizationIds.includes(organizationId)
				? organizationIds.filter((selectedId) => selectedId !== organizationId)
				: [...organizationIds, organizationId],
		);
	return (
		<div className="flex flex-col gap-3">
			{errorMessage !== null ? <div role="alert">{errorMessage}</div> : null}
			<div className="flex justify-end">
				<Button
					disabled={selectedWorkCount === 0}
					onClick={() => {
						setEditedOrganizationIds(null);
						setOpen(!open);
					}}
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
					<fieldset className="flex flex-col gap-1">
						<legend className="text-neutral-600">部署</legend>
						{organizations.map((organization) => (
							<label
								className="flex items-center gap-2"
								key={organization.organizationId}
							>
								<input
									checked={organizationIds.includes(
										organization.organizationId,
									)}
									onChange={() =>
										toggleOrganization(organization.organizationId)
									}
									type="checkbox"
								/>
								<span>{organization.organizationName}</span>
							</label>
						))}
					</fieldset>
					<Button
						disabled={
							target === null ||
							selectedWorkCount === 0 ||
							organizationIds.length === 0
						}
						onClick={() => {
							if (target === null || organizationIds.length === 0) return;
							onSubmit(target, organizationIds);
							setOpen(false);
							setChoice("");
							setNewSkillName("");
							setEditedOrganizationIds(null);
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
