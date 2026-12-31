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
	selectedWorkIds?: readonly string[];
	onToggleWork?: (workId: string) => void;
}

const columnHeaders = [
	"業務",
	"1日の回数",
	"1日の時間",
	"作業時間に占める割合",
	"担当者",
	"マニュアル",
];

export const WorkListTable = ({
	rows,
	selectedWorkIds = [],
	onToggleWork,
}: WorkListTableProperties) => (
	<table className="block w-full border border-neutral-300 text-sm md:table">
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
									{onToggleWork ? (
										<div className="flex items-center gap-2">
											<input
												type="checkbox"
												aria-label={`${row.workName}を選ぶ`}
												checked={selectedWorkIds.includes(row.workId)}
												onChange={() => onToggleWork(row.workId)}
											/>
											<span className="min-w-[7.5rem] md:min-w-0">
												{row.workName}
											</span>
										</div>
									) : null}
									{onToggleWork ? null : (
										<span className="min-w-[7.5rem] md:min-w-0">
											{row.workName}
										</span>
									)}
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
										className="flex justify-between gap-4 px-4 py-2 before:font-normal before:text-neutral-500 before:content-[attr(data-label)] md:table-cell md:px-4 md:py-3 md:before:hidden"
									>
										<div className="flex items-center gap-3">
											<span className="font-bold">
												{formatWorkingTimeSharePercent(
													workerStatisticsItem.workingTimeSharePercent,
												)}
											</span>
											<span
												aria-hidden="true"
												className="h-2 w-32 rounded bg-neutral-200"
											>
												<span
													className="block h-2 rounded bg-slate-500"
													style={{
														width: `${Math.min(100, workerStatisticsItem.workingTimeSharePercent)}%`,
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
										className="flex justify-between gap-4 px-4 py-2 before:font-normal before:text-neutral-500 before:content-[attr(data-label)] md:table-cell md:px-4 md:py-3 md:before:hidden"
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
