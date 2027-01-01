import { useCallback, useEffect, useState } from "react";
import type {
	ManualUsageInput,
	ManualUsageSource,
	ManualUsageSummaryResponse,
} from "../../domain/manualUsagePayload";
import {
	createManualUsage,
	fetchManualUsageSource,
	fetchManualUsageSummary,
} from "./manualUsageApiClient";

export type ManualUsageState = {
	loading: boolean;
	loadError: Error | null;
	summary: ManualUsageSummaryResponse | null;
	source: ManualUsageSource | null;
	recording: boolean;
	recordError: Error | null;
	record: (input: ManualUsageInput) => Promise<void>;
};

const toError = (error: unknown): Error =>
	error instanceof Error ? error : new Error(String(error));

export const useManualUsage = (manualId: string): ManualUsageState => {
	const [loading, setLoading] = useState(true);
	const [loadError, setLoadError] = useState<Error | null>(null);
	const [summary, setSummary] = useState<ManualUsageSummaryResponse | null>(
		null,
	);
	const [source, setSource] = useState<ManualUsageSource | null>(null);
	const [recording, setRecording] = useState(false);
	const [recordError, setRecordError] = useState<Error | null>(null);

	const load = useCallback(async () => {
		setLoading(true);
		setLoadError(null);
		try {
			const [nextSummary, nextSource] = await Promise.all([
				fetchManualUsageSummary(manualId),
				fetchManualUsageSource(manualId),
			]);
			setSummary(nextSummary);
			setSource(nextSource);
		} catch (error: unknown) {
			setLoadError(toError(error));
		} finally {
			setLoading(false);
		}
	}, [manualId]);

	useEffect(() => {
		void load();
	}, [load]);

	const record = useCallback(
		async (input: ManualUsageInput) => {
			const versionNumber = source?.latestVersionNumber ?? null;
			if (versionNumber === null) return;
			setRecording(true);
			setRecordError(null);
			try {
				await createManualUsage(manualId, versionNumber, input);
				setSummary(await fetchManualUsageSummary(manualId));
			} catch (error: unknown) {
				setRecordError(toError(error));
			} finally {
				setRecording(false);
			}
		},
		[manualId, source],
	);

	return {
		loading,
		loadError,
		summary,
		source,
		recording,
		recordError,
		record,
	};
};
