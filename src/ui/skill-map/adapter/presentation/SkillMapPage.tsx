import type { ReactNode } from "react";
import { Button } from "../../../../components/ui/button";
import { Card } from "../../../../components/ui/card";
import { skillLevels } from "../../../../domain/skill/SkillLevel";
import { cn } from "../../../../lib/utils";
import { formatOccurrenceAndMedian } from "../../domain/formatSkillValues";
import type {
	SkillMapOrganizationPayload,
	SkillMapPersonPayload,
	SkillMapSkillPayload,
} from "../../domain/skillMapPayload";
import { SkillLevelBadge } from "./SkillLevelBadge";

export type SkillMapPageProps = {
	skills: SkillMapSkillPayload[];
	people: SkillMapPersonPayload[];
	organizations: SkillMapOrganizationPayload[];
	selectedOrganizationId: string | null;
	canExportProficiency: boolean;
	exportCsvHref: string;
	onSelectOrganization: (organizationId: string | null) => void;
	onSelectSkill: (skillId: string) => void;
};

type LevelEntry = SkillMapPersonPayload["levels"][number];

const levelEntryOf = (
	person: SkillMapPersonPayload,
	skillId: string,
): LevelEntry | undefined =>
	person.levels.find((entry) => entry.skillId === skillId);

const badgeOf = (entry: LevelEntry | undefined): ReactNode => {
	if (entry === undefined) return null;
	if (entry.confirmedLevel !== null)
		return <SkillLevelBadge level={entry.confirmedLevel} kind="confirmed" />;
	if (entry.candidateLevel !== null)
		return <SkillLevelBadge level={entry.candidateLevel} kind="candidate" />;
	return null;
};

function GridCell({ entry }: { entry: LevelEntry | undefined }) {
	const badge = badgeOf(entry);
	if (entry === undefined || badge === null)
		return <span className="text-neutral-600">記録なし</span>;
	return (
		<span className="inline-flex items-center gap-2 whitespace-nowrap">
			{badge}
			<span className="text-sm text-neutral-900">
				{formatOccurrenceAndMedian(
					entry.occurrenceCount,
					entry.medianDurationSeconds,
				)}
			</span>
		</span>
	);
}

function OrganizationFilter({
	organizations,
	selectedOrganizationId,
	onSelectOrganization,
}: Pick<
	SkillMapPageProps,
	"organizations" | "selectedOrganizationId" | "onSelectOrganization"
>) {
	const options: { id: string | null; label: string }[] = [
		{ id: null, label: "全体" },
		...organizations.map((organization) => ({
			id: organization.organizationId,
			label: organization.organizationName,
		})),
	];
	return (
		<fieldset className="inline-flex max-w-full flex-wrap overflow-hidden rounded-md border border-neutral-300 bg-white">
			<legend className="sr-only">組織</legend>
			{options.map((option) => {
				const selected = option.id === selectedOrganizationId;
				return (
					<button
						key={option.id ?? "all"}
						type="button"
						aria-pressed={selected}
						onClick={() => onSelectOrganization(option.id)}
						className={cn(
							"px-4 py-2 text-sm",
							selected
								? "bg-action text-white"
								: "text-neutral-900 hover:bg-neutral-100",
						)}
					>
						{option.label}
					</button>
				);
			})}
		</fieldset>
	);
}

function Legend() {
	return (
		<ul className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
			{skillLevels.map((level) => (
				<li key={level} className="flex items-center gap-2">
					<SkillLevelBadge level={level} showName />
				</li>
			))}
			<li className="flex items-center gap-2">
				<SkillLevelBadge level={3} kind="candidate" />
				<span>候補</span>
			</li>
			<li className="text-neutral-600">記録なし</li>
		</ul>
	);
}

function SkillMapTable({
	skills,
	people,
	onSelectSkill,
}: Pick<SkillMapPageProps, "skills" | "people" | "onSelectSkill">) {
	return (
		<div className="hidden overflow-x-auto rounded-md border border-neutral-200 bg-white md:block">
			<table className="w-full min-w-max border-collapse text-sm">
				<thead>
					<tr className="border-b border-neutral-200 bg-neutral-50 text-left">
						<th scope="col" className="px-4 py-3 font-semibold">
							社員
						</th>
						{skills.map((skill) => (
							<th key={skill.skillId} scope="col" className="px-4 py-3">
								<SkillDetailLink
									skill={skill}
									onSelectSkill={onSelectSkill}
									className="font-semibold underline-offset-2 hover:underline"
								/>
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{people.map((person) => (
						<tr key={person.userId} className="border-b border-neutral-200">
							<th scope="row" className="px-4 py-3 text-left font-normal">
								<span className="block font-semibold">{person.userName}</span>
								<span className="block text-neutral-600">
									{person.organizationName}
								</span>
							</th>
							{skills.map((skill) => (
								<td key={skill.skillId} className="px-4 py-3">
									<GridCell entry={levelEntryOf(person, skill.skillId)} />
								</td>
							))}
						</tr>
					))}
					<tr className="bg-neutral-50">
						<th scope="row" className="px-4 py-3 text-left font-normal">
							一人で実施
						</th>
						{skills.map((skill) => (
							<td key={skill.skillId} className="px-4 py-3">
								<span className="text-lg font-semibold">
									{skill.independentPersonCount}
								</span>
								<span className="ml-1">名</span>
							</td>
						))}
					</tr>
					<tr className="bg-neutral-50">
						<th scope="row" className="px-4 py-3 text-left font-normal">
							マニュアル
						</th>
						{skills.map((skill) => (
							<td key={skill.skillId} className="px-4 py-3">
								{skill.manual === null ? "なし" : "あり"}
							</td>
						))}
					</tr>
				</tbody>
			</table>
		</div>
	);
}

function SkillDetailLink({
	skill,
	onSelectSkill,
	className,
}: {
	skill: SkillMapPageProps["skills"][number];
	onSelectSkill: (skillId: string) => void;
	className: string;
}) {
	return (
		<a
			href={`/skills/${encodeURIComponent(skill.skillId)}`}
			onClick={(event) => {
				if (
					event.button !== 0 ||
					event.metaKey ||
					event.ctrlKey ||
					event.shiftKey ||
					event.altKey
				) {
					return;
				}
				event.preventDefault();
				onSelectSkill(skill.skillId);
			}}
			className={className}
		>
			{skill.skillName}
		</a>
	);
}

function SkillMapCards({
	skills,
	people,
	onSelectSkill,
}: Pick<SkillMapPageProps, "skills" | "people" | "onSelectSkill">) {
	return (
		<div className="flex flex-col gap-4 md:hidden">
			{skills.map((skill) => (
				<Card key={skill.skillId} className="p-4">
					<div className="flex items-baseline justify-between gap-3 border-b border-neutral-200 pb-2">
						<SkillDetailLink
							skill={skill}
							onSelectSkill={onSelectSkill}
							className="min-w-0 break-words text-left font-semibold"
						/>
						<span className="whitespace-nowrap text-sm">
							<span className="text-lg font-semibold">
								{skill.independentPersonCount}
							</span>
							<span className="ml-1">名</span>
						</span>
					</div>
					<p className="text-sm text-neutral-600">
						マニュアル {skill.manual === null ? "なし" : "あり"}
					</p>
					<ul className="mt-2 flex flex-col">
						{people.map((person) => (
							<li
								key={person.userId}
								className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 py-2 last:border-b-0"
							>
								<span className="min-w-0 break-words">
									<span className="font-semibold">{person.userName}</span>{" "}
									<span className="text-sm text-neutral-600">
										{person.organizationName}
									</span>
								</span>
								<GridCell entry={levelEntryOf(person, skill.skillId)} />
							</li>
						))}
					</ul>
				</Card>
			))}
		</div>
	);
}

export function SkillMapPage({
	skills,
	people,
	organizations,
	selectedOrganizationId,
	canExportProficiency,
	exportCsvHref,
	onSelectOrganization,
	onSelectSkill,
}: SkillMapPageProps) {
	return (
		<section className="flex min-w-0 flex-col gap-4">
			<div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
				<h1 className="text-2xl font-semibold">スキルマップ</h1>
				{canExportProficiency ? (
					<Button asChild variant="outline">
						<a href={exportCsvHref} download>
							CSV 出力
						</a>
					</Button>
				) : null}
			</div>
			<div className="flex min-w-0 flex-wrap items-center gap-x-6 gap-y-3">
				<OrganizationFilter
					organizations={organizations}
					selectedOrganizationId={selectedOrganizationId}
					onSelectOrganization={onSelectOrganization}
				/>
				<Legend />
			</div>
			{skills.length === 0 ? (
				<p className="rounded-md border border-neutral-200 bg-white p-6 text-center text-neutral-600">
					スキルがありません
				</p>
			) : people.length === 0 ? (
				<p className="rounded-md border border-neutral-200 bg-white p-6 text-center text-neutral-600">
					社員がいません
				</p>
			) : (
				<>
					<SkillMapTable
						skills={skills}
						people={people}
						onSelectSkill={onSelectSkill}
					/>
					<SkillMapCards
						skills={skills}
						people={people}
						onSelectSkill={onSelectSkill}
					/>
				</>
			)}
		</section>
	);
}
