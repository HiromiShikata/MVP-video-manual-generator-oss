import { useCallback, useEffect, useMemo, useState } from "react";
import { apiFetch } from "../app/apiFetch";
import { userFacingErrorMessage } from "../app/userFacingErrorMessage";
import {
	fetchManualDetail,
	fetchManualSummaries,
	type ManualDetailValue,
	type ManualSummaryValue,
} from "./manualRepositoryRequests";

const messageOf = (error: unknown): string =>
	userFacingErrorMessage(error, "読み込めませんでした");

export const useManualSummaries = () => {
	const [summaries, setSummaries] = useState<ManualSummaryValue[] | null>(null);
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
	useEffect(() => {
		let active = true;
		fetchManualSummaries(apiFetch).then(
			(value) => {
				if (active) setSummaries(value);
			},
			(error: unknown) => {
				if (active) setErrorMessage(messageOf(error));
			},
		);
		return () => {
			active = false;
		};
	}, []);
	return { summaries, errorMessage };
};

export const useManualDetail = (manualId: string | null) => {
	const [revision, setRevision] = useState(0);
	const request = useMemo(() => ({ manualId, revision }), [manualId, revision]);
	const [detail, setDetail] = useState<ManualDetailValue | null>(null);
	useEffect(() => {
		if (request.manualId === null) {
			setDetail(null);
			return;
		}
		let active = true;
		fetchManualDetail(apiFetch, request.manualId).then(
			(value) => {
				if (active) setDetail(value);
			},
			() => {
				if (active) setDetail(null);
			},
		);
		return () => {
			active = false;
		};
	}, [request]);
	const reload = useCallback(() => setRevision((count) => count + 1), []);
	const updateVoiceReuseAllowed = useCallback(
		(voiceReuseAllowed: boolean) =>
			setDetail((currentDetail) =>
				currentDetail === null
					? currentDetail
					: { ...currentDetail, voiceReuseAllowed },
			),
		[],
	);
	return { detail, reload, updateVoiceReuseAllowed };
};
