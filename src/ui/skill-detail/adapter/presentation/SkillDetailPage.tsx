import type { ReactNode } from "react";
import { Button } from "../../../../components/ui/button";
import { Card } from "../../../../components/ui/card";
import { SkillLevelBadge } from "../../../skill-map/adapter/presentation/SkillLevelBadge";
import { formatDateOnly } from "../../../skill-map/domain/formatSkillValues";
import type {
	SkillDetailResponse,
	SkillPersonPayload,
} from "../../../skill-map/domain/skillMapPayload";

export type SkillDetailPageProps = {
	skillName: string;
	organizations?: { organizationId: string; organizationName: string }[];
	selectedOrganizationIds?: string[];
	independentPersonCount: number;
	referenceDurationSeconds?: number | null;
	durationLimitSeconds?: number | null;
	manual: SkillDetailResponse["manual"];
	works: SkillDetailResponse["works"];
	people: SkillPersonPayload[];
	canManageProficiency: boolean;
	actionMessage?: string | null;
	actionErrorMessage?: string | null;
	onRemoveWork: (workId: string) => void;
	onConfirmLevel: (userId: string) => void;
	onOpenSharingRequest: () => void;
	onOpenOrganizationDialog?: () => void;
};

const minutesOf = (seconds: number | null): number | null =>
	seconds === null ? null : Math.round(seconds / 60);

function Metric({
	label,
	value,
	unit,
	action,
}: {
	label: string;
	value: string;
	unit: string;
	action?: ReactNode;
}) {
	return (
		<div className="flex min-w-0 flex-row items-baseline justify-between gap-3 rounded-md border border-neutral-200 bg-white px-4 py-3 md:flex-col md:items-stretch md:justify-start md:gap-1 md:p-4">
			<span className="shrink-0 text-sm text-neutral-600">{label}</span>
			<div className="flex min-w-0 flex-wrap items-baseline justify-end gap-2 md:justify-start">
				<span className="min-w-0 break-words text-sm font-semibold">
					<span className="text-2xl">{value}</span>
					{unit === "" ? null : <span className="ml-1">{unit}</span>}
				</span>
				{action}
			</div>
		</div>
	);
}

function Summary({
	independentPersonCount,
	manual,
	readPersonCount,
	organizationNames,
	onOpenOrganizationDialog,
}: {
	organizationNames: string;
	independentPersonCount: number;
	manual: SkillDetailPageProps["manual"];
	readPersonCount: number | null;
	onOpenOrganizationDialog?: () => void;
}) {
	return (
		<dl className="flex flex-col gap-2 md:grid md:grid-cols-4 md:gap-3">
			<Metric
				label="部署"
				value={organizationNames}
				unit=""
				action={
					onOpenOrganizationDialog ? (
						<Button variant="outline" onClick={onOpenOrganizationDialog}>
							部署を変更
						</Button>
					) : null
				}
			/>
			<Metric
				label="一人でできる人"
				value={String(independentPersonCount)}
				unit="名"
			/>
			<Metric
				label="マニュアル"
				value={manual === null ? "なし" : "あり"}
				unit=""
			/>
			<Metric
				label="読んだ人"
				value={readPersonCount === null ? "-" : String(readPersonCount)}
				unit={readPersonCount === null ? "" : "名"}
			/>
		</dl>
	);
}

function LevelCell({ person }: { person: SkillPersonPayload }) {
	if (person.confirmed === null)
		return <span className="text-neutral-600">未確認</span>;
	return (
		<div className="flex flex-col gap-1">
			<SkillLevelBadge level={person.confirmed.skillLevel} />
			<span className="text-neutral-600">
				確認 {formatDateOnly(person.confirmed.assessedAt)}
			</span>
		</div>
	);
}

function CandidateCell({ person }: { person: SkillPersonPayload }) {
	if (person.candidateLevel === null)
		return <span className="text-neutral-600">記録なし</span>;
	return <SkillLevelBadge level={person.candidateLevel} kind="candidate" />;
}

function PersonTable({
	people,
	canManageProficiency,
	onConfirmLevel,
}: Pick<
	SkillDetailPageProps,
	"people" | "canManageProficiency" | "onConfirmLevel"
>) {
	return (
		<div className="hidden overflow-x-auto rounded-md border border-neutral-200 bg-white md:block">
			<table className="w-full border-collapse text-base">
				<thead>
					<tr className="border-b border-neutral-200 bg-neutral-50 text-left">
						<th scope="col" className="px-2 py-3 font-semibold">
							社員
						</th>
						<th scope="col" className="px-2 py-3 font-semibold">
							習熟度
						</th>
						<th scope="col" className="px-2 py-3 font-semibold">
							記録からの候補
						</th>
						<th scope="col" className="px-2 py-3 font-semibold">
							行った回数
						</th>
						<th scope="col" className="px-2 py-3 font-semibold">
							1回の時間
						</th>
						<th scope="col" className="px-2 py-3 font-semibold">
							最後に行った日
						</th>
						<th scope="col" className="px-2 py-3" />
					</tr>
				</thead>
				<tbody>
					{people.map((person) => (
						<tr key={person.userId} className="border-b border-neutral-200">
							<th scope="row" className="px-2 py-3 text-left font-normal">
								<span className="block whitespace-nowrap font-semibold">
									{person.userName}
								</span>
								<span className="block text-neutral-600">
									{person.organizationName}
								</span>
							</th>
							<td className="px-2 py-3">
								<LevelCell person={person} />
							</td>
							<td className="px-2 py-3">
								<CandidateCell person={person} />
							</td>
							<td className="whitespace-nowrap px-2 py-3">
								{person.occurrenceCount} 回
							</td>
							<td className="whitespace-nowrap px-2 py-3">
								{minutesOf(person.medianDurationSeconds) === null
									? "-"
									: `${minutesOf(person.medianDurationSeconds)} 分`}
							</td>
							<td className="whitespace-nowrap px-2 py-3">
								{formatDateOnly(person.lastPerformedAt)}
							</td>
							<td className="px-2 py-3 text-right">
								{canManageProficiency ? (
									<Button
										size="sm"
										className="self-start text-base"
										variant="outline"
										onClick={() => onConfirmLevel(person.userId)}
									>
										習熟度を確認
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

function PersonCards({
	people,
	canManageProficiency,
	onConfirmLevel,
}: Pick<
	SkillDetailPageProps,
	"people" | "canManageProficiency" | "onConfirmLevel"
>) {
	return (
		<ul aria-hidden="true" className="flex flex-col gap-3 md:hidden">
			{people.map((person) => (
				<li key={person.userId}>
					<Card className="flex flex-col gap-3 p-4">
						<div className="flex items-start justify-between gap-3">
							<div className="min-w-0">
								<p className="font-semibold">{person.userName}</p>
								<p className="text-sm text-neutral-600">
									{person.organizationName}
								</p>
							</div>
							<LevelCell person={person} />
						</div>
						<dl className="grid grid-cols-2 gap-2 text-sm">
							<div className="col-span-2">
								<dt className="text-sm text-neutral-600">記録からの候補</dt>
								<dd>
									<CandidateCell person={person} />
								</dd>
							</div>
							<div>
								<dt className="text-sm text-neutral-600">行った回数</dt>
								<dd>{person.occurrenceCount} 回</dd>
							</div>
							<div>
								<dt className="text-sm text-neutral-600">1回の時間</dt>
								<dd>
									{minutesOf(person.medianDurationSeconds) === null
										? "-"
										: `${minutesOf(person.medianDurationSeconds)} 分`}
								</dd>
							</div>
							<div>
								<dt className="text-sm text-neutral-600">最後に行った日</dt>
								<dd>{formatDateOnly(person.lastPerformedAt)}</dd>
							</div>
						</dl>
						{canManageProficiency ? (
							<Button
								size="sm"
								className="self-start text-sm"
								variant="outline"
								onClick={() => onConfirmLevel(person.userId)}
							>
								習熟度を確認
							</Button>
						) : null}
					</Card>
				</li>
			))}
		</ul>
	);
}

export function SkillDetailPage({
	skillName,
	organizations = [],
	independentPersonCount,
	manual,
	works,
	people,
	canManageProficiency,
	actionMessage = null,
	actionErrorMessage = null,
	onRemoveWork,
	onConfirmLevel,
	onOpenSharingRequest,
	onOpenOrganizationDialog,
}: SkillDetailPageProps) {
	const readPersonCount = manual === null ? null : manual.readPersonCount;
	return (
		<section
			lang="ja"
			className="flex min-w-0 flex-col gap-5 [word-break:auto-phrase]"
		>
			<div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
				<h1 className="min-w-0 break-words text-2xl font-semibold">
					{skillName}
				</h1>
				{canManageProficiency ? (
					<Button variant="outline" onClick={onOpenSharingRequest}>
						共有を依頼
					</Button>
				) : null}
			</div>
			<Summary
				organizationNames={organizations
					.map((organization) => organization.organizationName)
					.join("、")}
				independentPersonCount={independentPersonCount}
				manual={manual}
				readPersonCount={readPersonCount}
				onOpenOrganizationDialog={
					canManageProficiency ? onOpenOrganizationDialog : undefined
				}
			/>
			<div className="flex min-w-0 flex-wrap items-center gap-3 rounded-md border border-neutral-200 bg-white p-4">
				<span className="text-sm text-neutral-600">まとめた業務</span>
				{works.length === 0 ? (
					<span className="text-neutral-600">業務がありません</span>
				) : (
					works.map((work) => (
						<span
							key={work.workId}
							className="flex items-center gap-2 rounded-md border border-neutral-300 py-1 pl-3 pr-1 text-sm"
						>
							<span className="break-words">{work.workName}</span>
							{canManageProficiency ? (
								<Button
									size="sm"
									className="self-start text-sm"
									variant="outline"
									onClick={() => onRemoveWork(work.workId)}
								>
									外す
								</Button>
							) : null}
						</span>
					))
				)}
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
			{people.length === 0 ? (
				<p className="rounded-md border border-neutral-200 bg-white p-6 text-center text-neutral-600">
					社員がいません
				</p>
			) : (
				<>
					<PersonTable
						people={people}
						canManageProficiency={canManageProficiency}
						onConfirmLevel={onConfirmLevel}
					/>
					<PersonCards
						people={people}
						canManageProficiency={canManageProficiency}
						onConfirmLevel={onConfirmLevel}
					/>
				</>
			)}
		</section>
	);
}
