import type { WorkListGetResult } from "../../usecase/workList/WorkListGetUseCase";
import { userFacingErrorMessage } from "../app/userFacingErrorMessage";
import { EmptyListLine, useEmptyStateFlag } from "../EmptyListLine";
import { LIST_LOAD_FAILED_MESSAGE } from "../listLoad";
import type { SkillSummaryValue } from "../skill/skillRequests";
import { WorkAnalysisPending } from "../work-analysis-pending/WorkAnalysisPending";
import { WorkListSummary } from "./WorkListSummary";
import { WorkListTable } from "./WorkListTable";
import {
	type WorkSkillMapOrganizationOption,
	WorkSkillMapPanel,
	type WorkSkillMapTarget,
} from "./WorkSkillMapPanel";

export interface WorkListPageProperties {
	loading: boolean;
	error: Error | null;
	data: WorkListGetResult | null;
	skillMap?: {
		selectedWorkIds: readonly string[];
		onToggleWork: (workId: string) => void;
		skills: SkillSummaryValue[];
		organizations: WorkSkillMapOrganizationOption[];
		defaultOrganizationIds: string[];
		errorMessage: string | null;
		onSubmit: (target: WorkSkillMapTarget, organizationIds: string[]) => void;
	};
}

export const WorkListPage = ({
	loading,
	error,
	data,
	skillMap,
}: WorkListPageProperties) => {
	const emptyStateEnabled = useEmptyStateFlag();
	const showsEmptyState =
		emptyStateEnabled && data?.status === "analyzed" && data.rows.length === 0;
	return (
		<section className="flex flex-col gap-6">
			<h1 className="text-xl font-semibold text-neutral-950">業務</h1>
			{showsEmptyState ? <EmptyListLine objectName="業務" /> : null}
			{loading ? <p>読み込み中</p> : null}
			{error ? (
				<div role="alert">
					{userFacingErrorMessage(error, LIST_LOAD_FAILED_MESSAGE)}
				</div>
			) : null}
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
					{skillMap !== undefined ? (
						<WorkSkillMapPanel
							onSubmit={skillMap.onSubmit}
							errorMessage={skillMap.errorMessage}
							selectedWorkCount={skillMap.selectedWorkIds.length}
							skills={skillMap.skills}
							organizations={skillMap.organizations}
							defaultOrganizationIds={skillMap.defaultOrganizationIds}
						/>
					) : null}
					<div className="overflow-x-auto">
						<WorkListTable
							onToggleWork={skillMap?.onToggleWork}
							rows={data.rows}
							selectedWorkIds={skillMap?.selectedWorkIds}
						/>
					</div>
				</>
			) : null}
		</section>
	);
};
