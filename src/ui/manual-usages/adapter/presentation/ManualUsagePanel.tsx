import { useState } from "react";
import { ManualUsageApiError } from "../../domain/manualUsageApiError";
import type {
	ManualUsageInput,
	ManualUsageSource,
	ManualUsageSummaryResponse,
} from "../../domain/manualUsagePayload";

export interface ManualUsagePanelProperties {
	summary: ManualUsageSummaryResponse | null;
	loading: boolean;
	loadError: Error | null;
	source: ManualUsageSource | null;
	recording: boolean;
	recordError: Error | null;
	onRecord: (input: ManualUsageInput) => void;
}

const Metric = ({ label, value }: { label: string; value: string }) => (
	<div className="flex min-w-0 flex-col gap-1 rounded-md bg-neutral-100 p-3">
		<dt className="text-xs text-neutral-600">{label}</dt>
		<dd className="break-words text-lg font-semibold text-neutral-950">
			{value}
		</dd>
	</div>
);

const stuckValueOf = (summary: ManualUsageSummaryResponse): string =>
	summary.mostFrequentStuckStepNumber === null
		? "なし"
		: `手順 ${summary.mostFrequentStuckStepNumber}（${summary.mostFrequentStuckCount}回）`;

export const ManualUsagePanel = ({
	summary,
	loading,
	loadError,
	source,
	recording,
	recordError,
	onRecord,
}: ManualUsagePanelProperties) => {
	const [stuckStepNumber, setStuckStepNumber] = useState<number | null>(null);
	const steps = source?.steps ?? [];
	const permissionDenied =
		recordError instanceof ManualUsageApiError && recordError.status === 403;
	const unpublished = source !== null && source.latestVersionNumber === null;
	const canRecord =
		source?.latestVersionNumber != null && !recording && !permissionDenied;
	return (
		<section
			aria-labelledby="manual-usage-heading"
			className="flex min-w-0 flex-col gap-4 rounded-md border border-neutral-200 bg-white p-4"
		>
			<h2 id="manual-usage-heading" className="text-lg font-semibold">
				マニュアルの利用
			</h2>
			{loading ? <p className="text-sm">読み込み中</p> : null}
			{loadError ? (
				<p role="alert" className="text-sm text-red-700">
					{loadError.message}
				</p>
			) : null}
			{summary !== null ? (
				<dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
					<Metric label="読了" value={`${summary.readerCount} 名`} />
					<Metric label="使った人" value={`${summary.usageUserCount} 名`} />
					<Metric label="使った回数" value={`${summary.usageCount} 回`} />
					<Metric label="最も多いつまずき" value={stuckValueOf(summary)} />
				</dl>
			) : null}
			{loadError === null ? (
				<div className="flex flex-col gap-3 border-t border-neutral-200 pt-4">
					<p className="text-sm font-medium">マニュアルを使って記録する</p>
					{unpublished ? (
						<p className="text-sm text-neutral-600">
							公開された版がないため記録できません
						</p>
					) : null}
					<div>
						<button
							type="button"
							disabled={!canRecord}
							onClick={() =>
								onRecord({ usageResult: "completed", stuckStepNumber: null })
							}
							className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:bg-neutral-300"
						>
							できた
						</button>
					</div>
					<div className="flex flex-wrap items-end gap-2">
						<label className="flex min-w-0 flex-col gap-1 text-sm">
							つまずいた手順
							<select
								value={stuckStepNumber ?? ""}
								disabled={!canRecord || steps.length === 0}
								onChange={(event) =>
									setStuckStepNumber(
										event.target.value === ""
											? null
											: Number(event.target.value),
									)
								}
								className="min-w-0 rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm"
							>
								<option value="">手順を選ぶ</option>
								{steps.map((step) => (
									<option key={step.stepNumber} value={step.stepNumber}>
										{`手順 ${step.stepNumber}: ${step.instruction}`}
									</option>
								))}
							</select>
						</label>
						<button
							type="button"
							disabled={!canRecord || stuckStepNumber === null}
							onClick={() => {
								if (stuckStepNumber === null) return;
								onRecord({ usageResult: "stuck", stuckStepNumber });
							}}
							className="rounded-md border border-neutral-900 px-4 py-2 text-sm font-medium hover:bg-neutral-100 disabled:border-neutral-300 disabled:text-neutral-400"
						>
							つまずいた
						</button>
					</div>
					{recordError ? (
						<p role="alert" className="text-sm text-red-700">
							{recordError.message}
						</p>
					) : null}
				</div>
			) : null}
		</section>
	);
};
