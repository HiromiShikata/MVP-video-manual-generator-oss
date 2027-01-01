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
	independentPersonCount: number;
	referenceDurationSeconds: number | null;
	durationLimitSeconds: number | null;
	manual: SkillDetailResponse["manual"];
	works: SkillDetailResponse["works"];
	people: SkillPersonPayload[];
	canManageProficiency: boolean;
	actionMessage?: string | null;
	actionErrorMessage?: string | null;
	onRemoveWork: (workId: string) => void;
	onConfirmLevel: (userId: string) => void;
	onOpenSharingRequest: () => void;
};

const minutesOf = (seconds: number | null): number | null =>
	seconds === null ? null : Math.round(seconds / 60);

function Metric({
	label,
	value,
	unit,
}: {
	label: string;
	value: string;
	unit: string;
}) {
	return (
		<div className="flex flex-row items-baseline justify-between gap-3 rounded-md border border-neutral-200 bg-white px-4 py-3 md:flex-col md:justify-start md:gap-1 md:p-4">
			<span className="text-xs text-neutral-600">{label}</span>
			<span className="text-sm font-semibold">
				<span className="text-2xl">{value}</span>
				{unit === "" ? null : (
					<>
						<span> </span>
						<span className="ml-1 whitespace-nowrap">{unit}</span>
					</>
				)}
			</span>
		</div>
	);
}

function Summary({
	independentPersonCount,
	referenceDurationSeconds,
	durationLimitSeconds,
	manual,
	readPersonCount,
}: Pick<
	SkillDetailPageProps,
	| "independentPersonCount"
	| "referenceDurationSeconds"
	| "durationLimitSeconds"
	| "manual"
> & { readPersonCount: number | null }) {
	const referenceMinutes = minutesOf(referenceDurationSeconds);
	const limitMinutes = minutesOf(durationLimitSeconds);
	const usageMetrics =
		manual !== null &&
		manual.usageUserCount !== undefined &&
		manual.usageCount !== undefined &&
		manual.mostFrequentStuckStepNumber !== undefined &&
		manual.mostFrequentStuckCount !== undefined
			? manual
			: null;
	return (
		<dl className="flex flex-col gap-2 md:grid md:grid-cols-4 md:gap-3 lg:grid-cols-8">
			<Metric
				label="一人で実施"
				value={String(independentPersonCount)}
				unit="名"
			/>
			<Metric
				label="基準の時間"
				value={referenceMinutes === null ? "-" : String(referenceMinutes)}
				unit={referenceMinutes === null ? "" : "分"}
			/>
			<Metric
				label="段階 3 の上限"
				value={limitMinutes === null ? "-" : String(limitMinutes)}
				unit={limitMinutes === null ? "" : "分"}
			/>
			<Metric
				label="マニュアル"
				value={manual === null ? "なし" : `版 ${manual.manualVersionNumber}`}
				unit=""
			/>
			<Metric
				label="読了"
				value={readPersonCount === null ? "-" : String(readPersonCount)}
				unit={readPersonCount === null ? "" : "名"}
			/>
			{usageMetrics !== null ? (
				<>
					<Metric
						label="使った人"
						value={String(usageMetrics.usageUserCount)}
						unit="名"
					/>
					<Metric
						label="使った回数"
						value={String(usageMetrics.usageCount)}
						unit="回"
					/>
					<Metric
						label="最も多いつまずき"
						value={
							usageMetrics.mostFrequentStuckStepNumber === null
								? "なし"
								: `手順 ${usageMetrics.mostFrequentStuckStepNumber}`
						}
						unit={
							usageMetrics.mostFrequentStuckStepNumber === null
								? ""
								: `${usageMetrics.mostFrequentStuckCount} 回`
						}
					/>
				</>
			) : null}
		</dl>
	);
}

function LevelCell({ person }: { person: SkillPersonPayload }) {
	if (person.confirmed === null)
		return <span className="text-neutral-600">未確認</span>;
	return (
		<div className="flex flex-col gap-1">
			<SkillLevelBadge level={person.confirmed.skillLevel} showName />
			<span className="text-xs text-neutral-600">
				確認 {formatDateOnly(person.confirmed.assessedAt)}
			</span>
		</div>
	);
}

function CandidateCell({ person }: { person: SkillPersonPayload }) {
	if (person.candidateLevel === null)
		return <span className="text-neutral-600">記録なし</span>;
	return (
		<SkillLevelBadge level={person.candidateLevel} kind="candidate" showName />
	);
}

function PersonTable({
	people,
	canManageProficiency,
	onConfirmLevel,
}: Pick<
	SkillDetailPageProps,
	"people" | "canManageProficiency" | "onConfirmLevel"
>) {
	const showsManualUsage = people.some(
		(person) => person.manualUsageCount !== undefined,
	);
	return (
		<div className="hidden overflow-x-auto rounded-md border border-neutral-200 bg-white md:block">
			<table className="w-full min-w-max border-collapse text-sm">
				<thead>
					<tr className="border-b border-neutral-200 bg-neutral-50 text-left">
						<th scope="col" className="px-3 py-3 font-semibold">
							社員
						</th>
						<th scope="col" className="px-3 py-3 font-semibold">
							段階
						</th>
						<th scope="col" className="px-3 py-3 font-semibold">
							候補
						</th>
						<th scope="col" className="px-3 py-3 font-semibold">
							録画
						</th>
						<th scope="col" className="px-3 py-3 font-semibold">
							中央値
						</th>
						<th scope="col" className="px-3 py-3 font-semibold">
							最後
						</th>
						<th scope="col" className="px-3 py-3 font-semibold">
							読了
						</th>
						{showsManualUsage ? (
							<th scope="col" className="px-3 py-3 font-semibold">
								マニュアルの利用
							</th>
						) : null}
						<th scope="col" className="px-3 py-3 font-semibold">
							質問
						</th>
						<th scope="col" className="px-3 py-3" />
					</tr>
				</thead>
				<tbody>
					{people.map((person) => (
						<tr key={person.userId} className="border-b border-neutral-200">
							<th scope="row" className="px-3 py-3 text-left font-normal">
								<span className="block font-semibold">{person.userName}</span>
								<span className="block text-neutral-600">
									{person.organizationName}
								</span>
							</th>
							<td className="px-3 py-3">
								<LevelCell person={person} />
							</td>
							<td className="px-3 py-3">
								<CandidateCell person={person} />
							</td>
							<td className="whitespace-nowrap px-3 py-3">
								{person.occurrenceCount} 回
							</td>
							<td className="whitespace-nowrap px-3 py-3">
								{minutesOf(person.medianDurationSeconds) === null
									? "-"
									: `${minutesOf(person.medianDurationSeconds)} 分`}
							</td>
							<td className="whitespace-nowrap px-3 py-3">
								{formatDateOnly(person.lastPerformedAt)}
							</td>
							<td className="whitespace-nowrap px-3 py-3">
								{formatDateOnly(person.manualReadAt)}
							</td>
							{showsManualUsage ? (
								<td className="whitespace-nowrap px-3 py-3">
									{`${person.manualUsageCount ?? 0} 回`}
								</td>
							) : null}
							<td className="whitespace-nowrap px-3 py-3">
								{person.questionCount} 件
							</td>
							<td className="px-3 py-3 text-right">
								{canManageProficiency ? (
									<Button
										size="sm"
										className="self-start"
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
		<ul className="flex flex-col gap-3 md:hidden">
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
								<dt className="text-xs text-neutral-600">候補</dt>
								<dd>
									<CandidateCell person={person} />
								</dd>
							</div>
							<div>
								<dt className="text-xs text-neutral-600">録画</dt>
								<dd>{person.occurrenceCount} 回</dd>
							</div>
							<div>
								<dt className="text-xs text-neutral-600">中央値</dt>
								<dd>
									{minutesOf(person.medianDurationSeconds) === null
										? "-"
										: `${minutesOf(person.medianDurationSeconds)} 分`}
								</dd>
							</div>
							<div>
								<dt className="text-xs text-neutral-600">最後</dt>
								<dd>{formatDateOnly(person.lastPerformedAt)}</dd>
							</div>
							<div>
								<dt className="text-xs text-neutral-600">読了</dt>
								<dd>{formatDateOnly(person.manualReadAt)}</dd>
							</div>
							{person.manualUsageCount !== undefined ? (
								<div>
									<dt className="text-xs text-neutral-600">マニュアルの利用</dt>
									<dd>{`${person.manualUsageCount} 回`}</dd>
								</div>
							) : null}
							<div>
								<dt className="text-xs text-neutral-600">質問</dt>
								<dd>{person.questionCount} 件</dd>
							</div>
						</dl>
						{canManageProficiency ? (
							<Button
								size="sm"
								className="self-start"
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
	independentPersonCount,
	referenceDurationSeconds,
	durationLimitSeconds,
	manual,
	works,
	people,
	canManageProficiency,
	actionMessage = null,
	actionErrorMessage = null,
	onRemoveWork,
	onConfirmLevel,
	onOpenSharingRequest,
}: SkillDetailPageProps) {
	const readPersonCount = manual === null ? null : manual.readPersonCount;
	return (
		<section className="flex min-w-0 flex-col gap-5">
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
				independentPersonCount={independentPersonCount}
				referenceDurationSeconds={referenceDurationSeconds}
				durationLimitSeconds={durationLimitSeconds}
				manual={manual}
				readPersonCount={readPersonCount}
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
									className="self-start"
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
