import type { WorkListGetResult } from "../../usecase/workList/WorkListGetUseCase";
import { EmptyListLine, useEmptyStateFlag } from "../EmptyListLine";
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
}: WorkListPageProperties) => {
	const emptyStateEnabled = useEmptyStateFlag();
	const showsEmptyState =
		emptyStateEnabled && data?.status === "analyzed" && data.rows.length === 0;
	return (
		<section className="flex flex-col gap-6">
			<h1 className="text-xl font-semibold text-neutral-950">業務</h1>
			{showsEmptyState ? <EmptyListLine objectName="業務" /> : null}
			{loading ? <p>読み込み中</p> : null}
			{error ? <div role="alert">{error.message}</div> : null}
			{data?.status === "pending" ? (
				<WorkAnalysisPending
					recordedDayCount={data.recordedDayCount}
					requiredDayCount={data.requiredDayCount}
				/>
			) : null}
			{data?.status === "analyzed" && !showsEmptyState ? (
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
};
