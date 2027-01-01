import {
	formatDailyOccurrenceCount,
	formatDailyTimeSpan,
	formatWorkingTimeSharePercent,
	type ManualStatus,
	manualStatusLabel,
} from "./formatWorkListValues";

export interface WorkListUserStatistics {
	userId: string;
	userDisplayName: string;
	dailyOccurrenceCount: number;
	dailyTimeSpentSeconds: number;
	workingTimeSharePercent: number;
}

export interface WorkListRow {
	workId: string;
	workName: string;
	userStatistics: WorkListUserStatistics[];
	manualStatus: ManualStatus;
}

export interface WorkListTableProperties {
	rows: WorkListRow[];
}

const columnHeaders = [
	"業務",
	"1日の回数",
	"1日の時間",
	"作業時間に占める割合",
	"担当者",
	"マニュアル",
];

const largestWorkingTimeSharePercent = (rows: WorkListRow[]): number =>
	rows.reduce(
		(largest, row) =>
			row.userStatistics.reduce(
				(rowLargest, statistics) =>
					Math.max(rowLargest, statistics.workingTimeSharePercent),
				largest,
			),
		0,
	);

const shareBarWidthPercent = (
	sharePercent: number,
	largestSharePercent: number,
): number =>
	largestSharePercent === 0 ? 0 : (sharePercent / largestSharePercent) * 100;

export const WorkListTable = ({ rows }: WorkListTableProperties) => (
	<table className="block w-full text-sm md:table">
		<thead className="!hidden bg-neutral-100 text-left text-neutral-600 md:!table-header-group">
			<tr>
				{columnHeaders.map((header) => (
					<th key={header} className="px-4 py-3 font-normal">
						{header}
					</th>
				))}
			</tr>
		</thead>
		{rows.map((row) => {
			const workerStatistics = row.userStatistics.length
				? row.userStatistics
				: [null];

			return (
				<tbody key={row.workId} className="block md:table-row-group">
					{workerStatistics.map((workerStatisticsItem, workerIndex) => (
						<tr
							key={workerStatisticsItem?.userId ?? `${row.workId}-unassigned`}
							className="block border-t border-neutral-200 md:table-row"
						>
							{workerIndex === 0 && (
								<td
									rowSpan={workerStatistics.length}
									data-label="業務"
									className="flex justify-between gap-4 px-4 py-2 font-bold text-neutral-950 before:mr-4 before:font-normal before:text-neutral-500 before:content-[attr(data-label)] md:table-cell md:px-4 md:py-3 md:before:hidden"
								>
									<span className="min-w-[7.5rem] break-words text-right md:min-w-0 md:text-left">
										{row.workName}
									</span>
								</td>
							)}
							{workerStatisticsItem ? (
								<>
									<td
										data-label="1日の回数"
										className="flex justify-between gap-4 px-4 py-2 before:shrink-0 before:font-normal before:text-neutral-500 before:content-[attr(data-label)] md:table-cell md:px-4 md:py-3 md:before:hidden"
									>
										<span>
											{formatDailyOccurrenceCount(
												workerStatisticsItem.dailyOccurrenceCount,
											)}
										</span>
									</td>
									<td
										data-label="1日の時間"
										className="flex justify-between gap-4 px-4 py-2 before:shrink-0 before:font-normal before:text-neutral-500 before:content-[attr(data-label)] md:table-cell md:px-4 md:py-3 md:before:hidden"
									>
										<span>
											{formatDailyTimeSpan(
												workerStatisticsItem.dailyTimeSpentSeconds,
											)}
										</span>
									</td>
									<td
										data-label="作業時間に占める割合"
										className="flex justify-between gap-4 px-4 py-2 before:shrink-0 before:whitespace-nowrap before:font-normal before:text-neutral-500 before:content-[attr(data-label)] md:table-cell md:px-4 md:py-3 md:before:hidden"
									>
										<div className="flex min-w-0 flex-1 items-center gap-3 md:flex-none">
											<span className="min-w-12 font-bold">
												{formatWorkingTimeSharePercent(
													workerStatisticsItem.workingTimeSharePercent,
												)}
											</span>
											<span
												aria-hidden="true"
												className="h-2 min-w-0 flex-1 rounded bg-neutral-200 md:w-32 md:flex-none"
											>
												<span
													className="block h-2 rounded bg-slate-500"
													style={{
														width: `${shareBarWidthPercent(
															workerStatisticsItem.workingTimeSharePercent,
															largestWorkingTimeSharePercent(rows),
														)}%`,
													}}
												/>
											</span>
										</div>
									</td>
									<td
										data-label="担当者"
										className="flex justify-between gap-4 px-4 py-2 before:shrink-0 before:font-normal before:text-neutral-500 before:content-[attr(data-label)] md:table-cell md:px-4 md:py-3 md:before:hidden"
									>
										<span>{workerStatisticsItem.userDisplayName}</span>
									</td>
								</>
							) : (
								<>
									<td
										data-label="1日の回数"
										className="flex justify-between gap-4 px-4 py-2 before:shrink-0 before:font-normal before:text-neutral-500 before:content-[attr(data-label)] md:table-cell md:px-4 md:py-3 md:before:hidden"
									/>
									<td
										data-label="1日の時間"
										className="flex justify-between gap-4 px-4 py-2 before:shrink-0 before:font-normal before:text-neutral-500 before:content-[attr(data-label)] md:table-cell md:px-4 md:py-3 md:before:hidden"
									/>
									<td
										data-label="作業時間に占める割合"
										className="flex justify-between gap-4 px-4 py-2 before:shrink-0 before:whitespace-nowrap before:font-normal before:text-neutral-500 before:content-[attr(data-label)] md:table-cell md:px-4 md:py-3 md:before:hidden"
									/>
									<td
										data-label="担当者"
										className="flex justify-between gap-4 px-4 py-2 before:shrink-0 before:font-normal before:text-neutral-500 before:content-[attr(data-label)] md:table-cell md:px-4 md:py-3 md:before:hidden"
									/>
								</>
							)}
							{workerIndex === 0 && (
								<td
									rowSpan={workerStatistics.length}
									data-label="マニュアル"
									className="flex justify-between gap-4 px-4 py-2 before:mr-4 before:font-normal before:text-neutral-500 before:content-[attr(data-label)] md:table-cell md:px-4 md:py-3 md:before:hidden"
								>
									<span className="rounded border border-neutral-400 px-3 py-1">
										{manualStatusLabel[row.manualStatus]}
									</span>
								</td>
							)}
						</tr>
					))}
				</tbody>
			);
		})}
	</table>
);
