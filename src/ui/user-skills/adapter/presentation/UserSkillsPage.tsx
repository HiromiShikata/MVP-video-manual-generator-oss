import { Button } from "../../../../components/ui/button";
import { Card } from "../../../../components/ui/card";
import { SkillLevelBadge } from "../../../skill-map/adapter/presentation/SkillLevelBadge";
import {
	formatDateOnly,
	formatSkillNextRequirement,
} from "../../../skill-map/domain/formatSkillValues";
import { skillLevelNames } from "../../../skill-map/domain/skillLevelName";
import type { UserSkillsResponse } from "../../../skill-map/domain/skillMapPayload";

export type UserSkillsPageProps = {
	userName: string;
	organizationName: string;
	isViewer: boolean;
	skills: UserSkillsResponse["skills"];
	assessmentHistory: UserSkillsResponse["assessmentHistory"];
	actionMessage?: string | null;
	actionErrorMessage?: string | null;
	onSelfReport: (skillId: string) => void;
};

type SkillEntry = UserSkillsResponse["skills"][number];

function LevelCell({ skill }: { skill: SkillEntry }) {
	if (skill.confirmed === null)
		return <span className="text-neutral-600">未確認</span>;
	return (
		<div className="flex flex-col gap-1">
			<SkillLevelBadge level={skill.confirmed.skillLevel} />
			<span className="whitespace-nowrap text-base text-neutral-600">
				{formatDateOnly(skill.confirmed.assessedAt)}{" "}
				{skill.confirmed.assessedByUserName}
			</span>
			<span className="sr-only whitespace-nowrap">
				{skill.confirmed.assessedByUserName}
			</span>
		</div>
	);
}

function CandidateCell({ skill }: { skill: SkillEntry }) {
	if (skill.candidateLevel === null)
		return <span className="text-neutral-600">記録なし</span>;
	return <SkillLevelBadge level={skill.candidateLevel} kind="candidate" />;
}

function SelfReportCell({ skill }: { skill: SkillEntry }) {
	if (skill.selfReport === null)
		return <span className="text-neutral-600">-</span>;
	return (
		<div className="flex flex-col gap-1">
			<span className="whitespace-nowrap">
				{skillLevelNames[skill.selfReport.skillLevel]}
			</span>
			<span className="whitespace-nowrap text-base text-neutral-600">
				{formatDateOnly(skill.selfReport.assessedAt)}
			</span>
		</div>
	);
}

function SkillName({ skill }: { skill: SkillEntry }) {
	return (
		<div className="min-w-0">
			<p className="whitespace-nowrap font-semibold">{skill.skillName}</p>
			{skill.manual === null ? (
				<p className="whitespace-nowrap text-base text-neutral-600">
					マニュアル なし
				</p>
			) : null}
		</div>
	);
}

function SkillTable({
	skills,
	isViewer,
	onSelfReport,
}: Pick<UserSkillsPageProps, "skills" | "isViewer" | "onSelfReport">) {
	return (
		<div className="hidden overflow-x-auto rounded-md border border-neutral-200 bg-white md:block">
			<table className="w-full border-collapse text-base">
				<thead>
					<tr className="border-b border-neutral-200 bg-neutral-50 text-left">
						<th scope="col" className="px-1.5 py-3 font-semibold">
							業務
						</th>
						<th scope="col" className="px-1.5 py-3 font-semibold">
							習熟度
						</th>
						<th scope="col" className="px-1.5 py-3 font-semibold">
							記録からの候補
						</th>
						<th scope="col" className="px-1.5 py-3 font-semibold">
							次にすること
						</th>
						<th scope="col" className="px-1.5 py-3 font-semibold">
							申告
						</th>
						<th scope="col" className="px-1.5 py-3" />
					</tr>
				</thead>
				<tbody>
					{skills.map((skill) => (
						<tr key={skill.skillId} className="border-b border-neutral-200">
							<th scope="row" className="px-1.5 py-3 text-left font-normal">
								<SkillName skill={skill} />
							</th>
							<td className="whitespace-nowrap px-1.5 py-3">
								<LevelCell skill={skill} />
							</td>
							<td className="px-1.5 py-3">
								<CandidateCell skill={skill} />
							</td>
							<td className="px-1.5 py-3">
								<span className="whitespace-nowrap">
									{formatSkillNextRequirement(skill.nextRequirement)}
								</span>
							</td>
							<td className="px-1.5 py-3">
								<SelfReportCell skill={skill} />
							</td>
							<td className="px-1.5 py-3 text-right">
								{isViewer ? (
									<Button
										size="sm"
										className="self-start text-base"
										variant="outline"
										onClick={() => onSelfReport(skill.skillId)}
									>
										申告する
									</Button>
								) : null}
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

function SkillCards({
	skills,
	isViewer,
	onSelfReport,
}: Pick<UserSkillsPageProps, "skills" | "isViewer" | "onSelfReport">) {
	return (
		<ul aria-hidden="true" className="flex flex-col gap-3 md:hidden">
			{skills.map((skill) => (
				<li key={skill.skillId}>
					<Card className="flex flex-col gap-3 p-4">
						<div className="flex items-start justify-between gap-3">
							<SkillName skill={skill} />
							<LevelCell skill={skill} />
						</div>
						<dl className="grid grid-cols-2 gap-2 text-base">
							<div className="col-span-2">
								<dt className="text-base text-neutral-600">記録からの候補</dt>
								<dd>
									<CandidateCell skill={skill} />
								</dd>
							</div>
							<div className="col-span-2">
								<dt className="text-base text-neutral-600">次にすること</dt>
								<dd>
									<span className="whitespace-nowrap">
										{formatSkillNextRequirement(skill.nextRequirement)}
									</span>
								</dd>
							</div>
							<div>
								<dt className="text-base text-neutral-600">行った回数</dt>
								<dd>{skill.occurrenceCount} 回</dd>
							</div>
							<div>
								<dt className="text-base text-neutral-600">1回の時間</dt>
								<dd>
									{skill.medianDurationSeconds === null
										? "-"
										: `${Math.round(skill.medianDurationSeconds / 60)} 分`}
								</dd>
							</div>
							<div>
								<dt className="text-base text-neutral-600">申告</dt>
								<dd>
									<SelfReportCell skill={skill} />
								</dd>
							</div>
						</dl>
						{isViewer ? (
							<Button
								size="sm"
								className="self-start text-base"
								variant="outline"
								onClick={() => onSelfReport(skill.skillId)}
							>
								申告する
							</Button>
						) : null}
					</Card>
				</li>
			))}
		</ul>
	);
}

const historyKindLabelOf = (
	assessmentKind: UserSkillsResponse["assessmentHistory"][number]["assessmentKind"],
): string => (assessmentKind === "supervisorConfirmation" ? "確認" : "申告");

function AssessmentHistoryTable({
	assessmentHistory,
}: Pick<UserSkillsPageProps, "assessmentHistory">) {
	return (
		<section
			aria-labelledby="user-skills-history-heading"
			className="flex min-w-0 flex-col gap-2"
		>
			<h2 id="user-skills-history-heading" className="text-lg font-semibold">
				確認の履歴
			</h2>
			{assessmentHistory.length === 0 ? (
				<p className="rounded-md border border-neutral-200 bg-white p-4 text-neutral-600">
					履歴がありません
				</p>
			) : (
				<>
					<div className="hidden overflow-x-auto rounded-md border border-neutral-200 bg-white md:block">
						<table className="w-full border-collapse text-base">
							<thead>
								<tr className="border-b border-neutral-200 bg-neutral-50 text-left">
									<th scope="col" className="px-1.5 py-3 font-semibold">
										日付
									</th>
									<th scope="col" className="px-1.5 py-3 font-semibold">
										業務
									</th>
									<th scope="col" className="px-1.5 py-3 font-semibold">
										種別
									</th>
									<th scope="col" className="px-1.5 py-3 font-semibold">
										習熟度
									</th>
									<th scope="col" className="px-1.5 py-3 font-semibold">
										記録者
									</th>
								</tr>
							</thead>
							<tbody>
								{assessmentHistory.map((entry) => (
									<tr
										key={entry.skillAssessmentId}
										className="border-b border-neutral-200"
									>
										<td className="whitespace-nowrap px-1.5 py-3">
											{formatDateOnly(entry.assessedAt)}
										</td>
										<td className="px-1.5 py-3">{entry.skillName}</td>
										<td className="px-1.5 py-3">
											{historyKindLabelOf(entry.assessmentKind)}
										</td>
										<td className="px-1.5 py-3">
											{skillLevelNames[entry.skillLevel]}
										</td>
										<td className="px-1.5 py-3">{entry.assessedByUserName}</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
					<ul aria-hidden="true" className="flex flex-col gap-3 md:hidden">
						{assessmentHistory.map((entry) => (
							<li key={entry.skillAssessmentId}>
								<Card className="flex flex-col gap-1 p-4 text-base">
									<p className="font-semibold">
										{entry.skillName} ・{" "}
										{historyKindLabelOf(entry.assessmentKind)}{" "}
										{skillLevelNames[entry.skillLevel]}
									</p>
									<p className="text-neutral-600">
										{formatDateOnly(entry.assessedAt)}{" "}
										{entry.assessedByUserName}
									</p>
								</Card>
							</li>
						))}
					</ul>
				</>
			)}
		</section>
	);
}

export function UserSkillsPage({
	userName,
	organizationName,
	isViewer,
	skills,
	assessmentHistory,
	actionMessage = null,
	actionErrorMessage = null,
	onSelfReport,
}: UserSkillsPageProps) {
	return (
		<section
			lang="ja"
			className="flex min-w-0 flex-col gap-5 [word-break:auto-phrase]"
		>
			<div className="min-w-0">
				<h1 className="text-2xl font-semibold">
					{isViewer ? "自分のスキル" : `${userName} のスキル`}
				</h1>
				<p className="text-base text-neutral-600">
					{isViewer ? `${userName} ・ ${organizationName}` : organizationName}
				</p>
			</div>
			{actionMessage !== null ? (
				<p role="status" className="text-base">
					{actionMessage}
				</p>
			) : null}
			{actionErrorMessage !== null ? (
				<p role="alert" className="text-base text-error">
					{actionErrorMessage}
				</p>
			) : null}
			{skills.length === 0 ? (
				<p className="rounded-md border border-neutral-200 bg-white p-6 text-center text-neutral-600">
					スキルがありません
				</p>
			) : (
				<>
					<SkillTable
						skills={skills}
						isViewer={isViewer}
						onSelfReport={onSelfReport}
					/>
					<SkillCards
						skills={skills}
						isViewer={isViewer}
						onSelfReport={onSelfReport}
					/>
				</>
			)}
			<AssessmentHistoryTable assessmentHistory={assessmentHistory} />
		</section>
	);
}
