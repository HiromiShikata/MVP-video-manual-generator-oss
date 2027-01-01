import type { ReactNode } from "react";
import { Button } from "../../../../components/ui/button";
import { Card } from "../../../../components/ui/card";
import { cn } from "../../../../lib/utils";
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
	onSelectOrganization: (organizationId: string) => void;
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
		return (
			<SkillLevelBadge
				level={entry.confirmedLevel}
				kind="confirmed"
				className="w-full"
			/>
		);
	if (entry.candidateLevel !== null)
		return (
			<SkillLevelBadge
				level={entry.candidateLevel}
				kind="candidate"
				className="w-full"
			/>
		);
	return null;
};

function GridCell({ entry }: { entry: LevelEntry | undefined }) {
	const badge = badgeOf(entry);
	if (badge === null)
		return (
			<span
				role="img"
				className="block text-center text-neutral-600"
				aria-label="記録なし"
			>
				－
			</span>
		);
	return badge;
}

function OrganizationFilter({
	organizations,
	selectedOrganizationId,
	onSelectOrganization,
}: Pick<
	SkillMapPageProps,
	"organizations" | "selectedOrganizationId" | "onSelectOrganization"
>) {
	return (
		<fieldset className="inline-flex max-w-full flex-wrap overflow-hidden rounded-md border border-neutral-300 bg-white">
			<legend className="sr-only">部署</legend>
			{organizations.map((organization) => {
				const selected = organization.organizationId === selectedOrganizationId;
				return (
					<button
						key={organization.organizationId}
						type="button"
						aria-pressed={selected}
						onClick={() => onSelectOrganization(organization.organizationId)}
						className={cn(
							"px-4 py-2 text-base",
							selected
								? "bg-action text-white"
								: "text-neutral-900 hover:bg-neutral-100",
						)}
					>
						{organization.organizationName}
					</button>
				);
			})}
		</fieldset>
	);
}

function Legend() {
	return (
		<ul className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
			<li className="flex items-center gap-2">
				<span className="inline-block size-4 rounded-sm bg-skill-level-3-bg" />
				<span>確認済み</span>
			</li>
			<li className="flex items-center gap-2">
				<span className="inline-block size-4 rounded-sm border-2 border-neutral-400 bg-white" />
				<span>確認前</span>
			</li>
		</ul>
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

function SkillMapTable({
	skills,
	people,
	onSelectSkill,
}: Pick<SkillMapPageProps, "skills" | "people" | "onSelectSkill">) {
	return (
		<div className="hidden overflow-x-auto rounded-md border border-neutral-200 bg-white md:block">
			<table className="w-full min-w-[40rem] table-fixed border-collapse text-base">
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
							一人でできる人
						</th>
						{skills.map((skill) => (
							<td role="presentation" key={skill.skillId} className="px-4 py-3">
								<span className="font-semibold">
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
							<td role="presentation" key={skill.skillId} className="px-4 py-3">
								{skill.manual === null ? "なし" : "あり"}
							</td>
						))}
					</tr>
				</tbody>
			</table>
		</div>
	);
}

function SkillMapCards({
	skills,
	people,
	onSelectSkill,
}: Pick<SkillMapPageProps, "skills" | "people" | "onSelectSkill">) {
	return (
		<div
			aria-hidden="true"
			data-testid="skill-map-cards"
			className="flex flex-col gap-4 md:hidden"
		>
			{skills.map((skill) => (
				<Card key={skill.skillId} className="p-4">
					<div className="flex items-baseline justify-between gap-3 border-b border-neutral-200 pb-2">
						<SkillDetailLink
							skill={skill}
							onSelectSkill={onSelectSkill}
							className="min-w-0 break-words text-left text-base font-semibold"
						/>
						<span className="whitespace-nowrap text-sm">
							<span className="font-semibold">
								{skill.independentPersonCount}
							</span>
							<span className="ml-1">名</span>
						</span>
					</div>
					<p className="py-2 text-sm text-neutral-600">
						マニュアル {skill.manual === null ? "なし" : "あり"}
					</p>
					<ul className="mt-2 flex flex-col">
						{people.map((person) => (
							<li
								key={person.userId}
								className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 py-2 last:border-b-0"
							>
								<span className="min-w-0 break-words text-base font-semibold">
									{person.userName}
								</span>
								<span className="w-36 shrink-0">
									<GridCell entry={levelEntryOf(person, skill.skillId)} />
								</span>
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
		<section
			lang="ja"
			className="flex min-w-0 flex-col gap-4 [word-break:auto-phrase]"
		>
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
				{organizations.length > 0 ? (
					<OrganizationFilter
						organizations={organizations}
						selectedOrganizationId={selectedOrganizationId}
						onSelectOrganization={onSelectOrganization}
					/>
				) : null}
				<Legend />
			</div>
			{organizations.length === 0 ? (
				<p className="rounded-md border border-neutral-200 bg-white p-6 text-center text-base text-neutral-600">
					部署がありません
				</p>
			) : skills.length === 0 ? (
				<p className="rounded-md border border-neutral-200 bg-white p-6 text-center text-base text-neutral-600">
					スキルがありません
				</p>
			) : people.length === 0 ? (
				<p className="rounded-md border border-neutral-200 bg-white p-6 text-center text-base text-neutral-600">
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
					<span className="sr-only">記録なし</span>
				</>
			)}
		</section>
	);
}
