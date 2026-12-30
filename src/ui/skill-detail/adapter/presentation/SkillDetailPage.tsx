import { Button } from "../../../../components/ui/button";
import { Card } from "../../../../components/ui/card";
import { SkillLevelBadge } from "../../../skill-map/adapter/presentation/SkillLevelBadge";
import {
	formatDateOnly,
	formatMinutes,
	formatSkillNextRequirement,
} from "../../../skill-map/domain/formatSkillValues";
import { skillLevelNames } from "../../../skill-map/domain/skillLevelName";
import type {
	SkillDetailResponse,
	SkillPersonPayload,
} from "../../../skill-map/domain/skillMapPayload";

export type SkillDetailPageProps = {
	skillName: string;
	independentPersonCount: number;
	referenceDurationSeconds: number | null;
	durationLimitSeconds: number | null;
	manual: SkillDetailResponse["manual"];
	works: SkillDetailResponse["works"];
	people: SkillPersonPayload[];
	hiddenPersonCount: number;
	canManageProficiency: boolean;
	assessmentHistory: SkillDetailResponse["assessmentHistory"];
	actionMessage?: string | null;
	actionErrorMessage?: string | null;
	onBackToSkillMap: () => void;
	onRemoveWork: (workId: string) => void;
	onConfirmLevel: (userId: string) => void;
	onRequestSharing: (userId: string) => void;
};

function Summary({
	independentPersonCount,
	referenceDurationSeconds,
	durationLimitSeconds,
	manual,
}: Pick<
	SkillDetailPageProps,
	| "independentPersonCount"
	| "referenceDurationSeconds"
	| "durationLimitSeconds"
	| "manual"
>) {
	const items = [
		{
			label: "一人で実施",
			value: (
				<>
					<span className="text-2xl font-semibold">
						{independentPersonCount}
					</span>
					<span className="ml-1">名</span>
				</>
			),
		},
		{
			label: "マニュアル",
			value:
				manual === null ? "なし" : `あり（読了 ${manual.readPersonCount} 名）`,
		},
		{ label: "基準の時間", value: formatMinutes(referenceDurationSeconds) },
		{
			label: "時間の上限",
			value:
				durationLimitSeconds === null
					? "-分"
					: formatMinutes(durationLimitSeconds),
		},
	];
	return (
		<dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
			{items.map((item) => (
				<div
					key={item.label}
					className="rounded-md border border-neutral-200 bg-white p-3"
				>
					<dt className="text-xs text-neutral-600">{item.label}</dt>
					<dd className="mt-1 text-sm font-semibold">{item.value}</dd>
				</div>
			))}
		</dl>
	);
}

function PersonRow({
	person,
	canManageProficiency,
	onConfirmLevel,
	onRequestSharing,
}: {
	person: SkillPersonPayload;
	canManageProficiency: boolean;
	onConfirmLevel: (userId: string) => void;
	onRequestSharing: (userId: string) => void;
}) {
	return (
		<Card className="flex flex-col gap-3 p-4">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div className="min-w-0">
					<p className="font-semibold">{person.userName}</p>
					<p className="text-sm text-neutral-600">{person.organizationName}</p>
				</div>
				<div className="flex items-center gap-3">
					{person.confirmed !== null ? (
						<SkillLevelBadge level={person.confirmed.skillLevel} showName />
					) : person.candidateLevel !== null ? (
						<SkillLevelBadge
							level={person.candidateLevel}
							kind="candidate"
							showName
						/>
					) : (
						<span className="text-sm text-neutral-600">記録なし</span>
					)}
				</div>
			</div>
			<dl className="grid grid-cols-2 gap-2 text-sm md:grid-cols-4">
				<div>
					<dt className="text-xs text-neutral-600">録画の回数</dt>
					<dd>{person.occurrenceCount} 回</dd>
				</div>
				<div>
					<dt className="text-xs text-neutral-600">時間の中央値</dt>
					<dd>{formatMinutes(person.medianDurationSeconds)}</dd>
				</div>
				<div>
					<dt className="text-xs text-neutral-600">最後に行った日</dt>
					<dd>{formatDateOnly(person.lastPerformedAt)}</dd>
				</div>
				<div>
					<dt className="text-xs text-neutral-600">読了日</dt>
					<dd>{formatDateOnly(person.manualReadAt)}</dd>
				</div>
			</dl>
			<p className="text-sm">
				次の段階: {formatSkillNextRequirement(person.nextRequirement)}
			</p>
			{person.selfReport !== null ? (
				<p className="text-sm text-neutral-600">
					申告 {skillLevelNames[person.selfReport.skillLevel]}
				</p>
			) : null}
			{canManageProficiency ? (
				<div className="flex flex-wrap gap-2">
					<Button size="sm" onClick={() => onConfirmLevel(person.userId)}>
						習熟度を確認
					</Button>
					<Button
						size="sm"
						variant="outline"
						onClick={() => onRequestSharing(person.userId)}
					>
						共有を依頼
					</Button>
				</div>
			) : null}
		</Card>
	);
}

export function SkillDetailPage({
	skillName,
	independentPersonCount,
	referenceDurationSeconds,
	durationLimitSeconds,
	manual,
	works,
	people,
	hiddenPersonCount,
	canManageProficiency,
	assessmentHistory,
	actionMessage = null,
	actionErrorMessage = null,
	onBackToSkillMap,
	onRemoveWork,
	onConfirmLevel,
	onRequestSharing,
}: SkillDetailPageProps) {
	return (
		<section className="flex min-w-0 flex-col gap-5">
			<div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
				<h1 className="min-w-0 text-2xl font-semibold">{skillName}</h1>
				<Button variant="outline" size="sm" onClick={onBackToSkillMap}>
					スキルマップ
				</Button>
			</div>
			<Summary
				independentPersonCount={independentPersonCount}
				referenceDurationSeconds={referenceDurationSeconds}
				durationLimitSeconds={durationLimitSeconds}
				manual={manual}
			/>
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
			<section
				aria-labelledby="skill-works-heading"
				className="flex flex-col gap-2"
			>
				<h2 id="skill-works-heading" className="text-lg font-semibold">
					業務
				</h2>
				{works.length === 0 ? (
					<p className="text-neutral-600">業務がありません</p>
				) : (
					<ul className="flex flex-col divide-y divide-neutral-200 rounded-md border border-neutral-200 bg-white">
						{works.map((work) => (
							<li
								key={work.workId}
								className="flex items-center justify-between gap-3 px-4 py-2"
							>
								<span className="min-w-0 break-words">{work.workName}</span>
								{canManageProficiency ? (
									<Button
										size="sm"
										variant="outline"
										onClick={() => onRemoveWork(work.workId)}
									>
										外す
									</Button>
								) : null}
							</li>
						))}
					</ul>
				)}
			</section>
			<section
				aria-labelledby="skill-people-heading"
				className="flex flex-col gap-2"
			>
				<h2 id="skill-people-heading" className="text-lg font-semibold">
					社員
				</h2>
				{people.length === 0 ? (
					<p className="text-neutral-600">社員がいません</p>
				) : (
					<ul className="flex flex-col gap-3">
						{people.map((person) => (
							<li key={person.userId}>
								<PersonRow
									person={person}
									canManageProficiency={canManageProficiency}
									onConfirmLevel={onConfirmLevel}
									onRequestSharing={onRequestSharing}
								/>
							</li>
						))}
					</ul>
				)}
				{hiddenPersonCount > 0 ? (
					<p className="text-sm text-neutral-600">
						見られない社員 {hiddenPersonCount} 名
					</p>
				) : null}
			</section>
			<section
				aria-labelledby="skill-history-heading"
				className="flex flex-col gap-2"
			>
				<h2 id="skill-history-heading" className="text-lg font-semibold">
					確認の履歴
				</h2>
				{assessmentHistory.length === 0 ? (
					<p className="text-neutral-600">履歴がありません</p>
				) : (
					<ul className="flex flex-col divide-y divide-neutral-200 rounded-md border border-neutral-200 bg-white text-sm">
						{assessmentHistory.map((entry) => (
							<li
								key={entry.skillAssessmentId}
								className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2"
							>
								<span className="text-neutral-600">
									{formatDateOnly(entry.assessedAt)}
								</span>
								<span className="font-semibold">{entry.assessedUserName}</span>
								<span>{skillLevelNames[entry.skillLevel]}</span>
								<span className="text-neutral-600">
									{entry.assessmentKind === "supervisorConfirmation"
										? "確認"
										: "申告"}
									・{entry.assessedByUserName}
								</span>
							</li>
						))}
					</ul>
				)}
			</section>
		</section>
	);
}
