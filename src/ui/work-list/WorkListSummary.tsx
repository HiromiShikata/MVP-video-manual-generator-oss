export interface WorkListSummaryProperties {
	analyzedAt: string;
	analyzedRecordingDayCount: number;
	recorderCount: number;
}

const formatAnalyzedAt = (analyzedAt: string): string => {
	const jstDate = new Date(Date.parse(analyzedAt) + 9 * 60 * 60 * 1000);
	return `${[
		jstDate.getUTCFullYear().toString().padStart(4, "0"),
		(jstDate.getUTCMonth() + 1).toString().padStart(2, "0"),
		jstDate.getUTCDate().toString().padStart(2, "0"),
	].join(
		"-",
	)} ${jstDate.getUTCHours().toString().padStart(2, "0")}:${jstDate.getUTCMinutes().toString().padStart(2, "0")}`;
};

export const WorkListSummary = ({
	analyzedAt,
	analyzedRecordingDayCount,
	recorderCount,
}: WorkListSummaryProperties) => (
	<div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
		<div className="w-[170px] shrink-0 rounded-lg border border-neutral-200 bg-white p-4">
			<p className="text-sm text-neutral-500">最終分析</p>
			<p className="mt-2 text-sm font-bold text-neutral-950">
				{formatAnalyzedAt(analyzedAt)}
			</p>
		</div>
		<div className="w-[170px] shrink-0 rounded-lg border border-neutral-200 bg-white p-4">
			<p className="text-sm text-neutral-500">分析した録画</p>
			<p className="mt-2 text-sm font-bold text-neutral-950">
				{analyzedRecordingDayCount}日分
			</p>
		</div>
		<div className="w-[170px] shrink-0 rounded-lg border border-neutral-200 bg-white p-4">
			<p className="text-sm text-neutral-500">録画した人</p>
			<p className="mt-2 text-sm font-bold text-neutral-950">
				{recorderCount}人
			</p>
		</div>
	</div>
);
