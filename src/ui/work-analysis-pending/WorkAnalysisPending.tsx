import { ListChecks } from "lucide-react";

export interface WorkAnalysisPendingProperties {
	recordedDayCount: number;
	requiredDayCount: number;
}

export const WorkAnalysisPending = ({
	recordedDayCount,
	requiredDayCount,
}: WorkAnalysisPendingProperties) => (
	<section className="flex flex-col items-center gap-4 py-24">
		<ListChecks
			aria-hidden="true"
			className="text-4xl text-neutral-600"
			size={36}
		/>
		<h2
			id="work-analysis-pending-recorded-day-heading"
			className="text-base font-bold text-neutral-800"
		>
			録画した日
		</h2>
		<div
			role="progressbar"
			tabIndex={0}
			aria-labelledby="work-analysis-pending-recorded-day-heading"
			aria-valuenow={recordedDayCount}
			aria-valuemin={0}
			aria-valuemax={requiredDayCount}
			className="h-2 w-64 overflow-hidden rounded bg-neutral-200"
		>
			<div
				className="h-full bg-slate-500"
				style={{
					width: `${requiredDayCount === 0 ? 0 : (recordedDayCount / requiredDayCount) * 100}%`,
				}}
			/>
		</div>
		<p className="text-sm font-bold text-neutral-700">
			{recordedDayCount} / {requiredDayCount}日
		</p>
	</section>
);
