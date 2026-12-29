import type { WorkListGetResult } from "../../usecase/workList/WorkListGetUseCase";
import { EmptyListLine } from "../EmptyListLine";
import { WorkAnalysisPending } from "../work-analysis-pending/WorkAnalysisPending";
import { WorkListSummary } from "./WorkListSummary";
import { WorkListTable } from "./WorkListTable";

export interface WorkListPageProperties {
	loading: boolean;
	error: Error | null;
	data: WorkListGetResult | null;
}

export const WorkListPage = ({
	loading,
	error,
	data,
}: WorkListPageProperties) => (
	<section className="flex flex-col gap-6">
		<h1 className="text-xl font-semibold text-neutral-950">業務</h1>
		{data?.status === "analyzed" && data.rows.length === 0 ? (
			<EmptyListLine objectName="業務" />
		) : null}
		{loading ? <p>読み込み中</p> : null}
		{error ? <div role="alert">{error.message}</div> : null}
		{data?.status === "pending" ? (
			<WorkAnalysisPending
				recordedDayCount={data.recordedDayCount}
				requiredDayCount={data.requiredDayCount}
			/>
		) : null}
		{data?.status === "analyzed" ? (
			<>
				<WorkListSummary
					analyzedAt={data.analyzedAt}
					analyzedRecordingDayCount={data.analyzedRecordingDayCount}
					recorderCount={data.recorderCount}
				/>
				<div className="overflow-x-auto">
					<WorkListTable rows={data.rows} />
				</div>
			</>
		) : null}
	</section>
);
