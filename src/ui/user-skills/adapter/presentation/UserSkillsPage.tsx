import { Button } from "../../../../components/ui/button";
import { Card } from "../../../../components/ui/card";
import { SkillLevelBadge } from "../../../skill-map/adapter/presentation/SkillLevelBadge";
import {
	formatDateOnly,
	formatMinutes,
	formatSkillNextRequirement,
} from "../../../skill-map/domain/formatSkillValues";
import { skillLevelNames } from "../../../skill-map/domain/skillLevelName";
import type { UserSkillsResponse } from "../../../skill-map/domain/skillMapPayload";

export type UserSkillsPageProps = {
	userName: string;
	organizationName: string;
	isViewer: boolean;
	skills: UserSkillsResponse["skills"];
	actionMessage?: string | null;
	actionErrorMessage?: string | null;
	onSelfReport: (skillId: string) => void;
};

function SkillRow({
	skill,
	isViewer,
	onSelfReport,
}: {
	skill: UserSkillsResponse["skills"][number];
	isViewer: boolean;
	onSelfReport: (skillId: string) => void;
}) {
	return (
		<Card className="flex flex-col gap-3 p-4">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<h2 className="min-w-0 break-words text-lg font-semibold">
					{skill.skillName}
				</h2>
				{isViewer ? (
					<Button
						size="sm"
						variant="outline"
						onClick={() => onSelfReport(skill.skillId)}
					>
						申告する
					</Button>
				) : null}
			</div>
			<div className="flex flex-wrap items-center gap-4">
				{skill.confirmed !== null ? (
					<SkillLevelBadge level={skill.confirmed.skillLevel} showName />
				) : skill.candidateLevel !== null ? (
					<SkillLevelBadge
						level={skill.candidateLevel}
						kind="candidate"
						showName
					/>
				) : (
					<span className="text-sm text-neutral-600">記録なし</span>
				)}
				{skill.confirmed !== null ? (
					<span className="text-sm text-neutral-600">
						確認 {skill.confirmed.assessedByUserName} ・{" "}
						{formatDateOnly(skill.confirmed.assessedAt)}
					</span>
				) : null}
				{skill.selfReport !== null ? (
					<span className="text-sm text-neutral-600">
						申告 {skillLevelNames[skill.selfReport.skillLevel]}
					</span>
				) : null}
			</div>
			<dl className="grid grid-cols-2 gap-2 text-sm md:grid-cols-4">
				<div>
					<dt className="text-xs text-neutral-600">録画の回数</dt>
					<dd>{skill.occurrenceCount} 回</dd>
				</div>
				<div>
					<dt className="text-xs text-neutral-600">時間の中央値</dt>
					<dd>{formatMinutes(skill.medianDurationSeconds)}</dd>
				</div>
				<div>
					<dt className="text-xs text-neutral-600">最後に行った日</dt>
					<dd>{formatDateOnly(skill.lastPerformedAt)}</dd>
				</div>
				<div>
					<dt className="text-xs text-neutral-600">読了日</dt>
					<dd>{formatDateOnly(skill.manualReadAt)}</dd>
				</div>
			</dl>
			<p className="text-sm">
				次の段階: {formatSkillNextRequirement(skill.nextRequirement)}
			</p>
		</Card>
	);
}

export function UserSkillsPage({
	userName,
	organizationName,
	isViewer,
	skills,
	actionMessage = null,
	actionErrorMessage = null,
	onSelfReport,
}: UserSkillsPageProps) {
	return (
		<section className="flex min-w-0 flex-col gap-5">
			<div className="min-w-0">
				<h1 className="text-2xl font-semibold">
					{isViewer ? "自分のスキル" : `${userName} のスキル`}
				</h1>
				<p className="text-sm text-neutral-600">{organizationName}</p>
			</div>
			{actionMessage !== null ? (
				<p role="status" className="text-sm">
					{actionMessage}
				</p>
			) : null}
			{actionErrorMessage !== null ? (
				<p role="alert" className="text-sm text-error">
					{actionErrorMessage}
				</p>
			) : null}
			{skills.length === 0 ? (
				<p className="rounded-md border border-neutral-200 bg-white p-6 text-center text-neutral-600">
					スキルがありません
				</p>
			) : (
				<ul className="flex flex-col gap-3">
					{skills.map((skill) => (
						<li key={skill.skillId}>
							<SkillRow
								skill={skill}
								isViewer={isViewer}
								onSelfReport={onSelfReport}
							/>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}
