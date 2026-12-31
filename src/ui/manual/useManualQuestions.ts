import { useCallback, useEffect, useRef, useState } from "react";
import {
	answerManualQuestion,
	askManualQuestion,
	fetchManualQuestions,
	type ManualQuestionValue,
} from "../skill/skillRequests";

export const useManualQuestions = (
	enabled: boolean,
	manualId: string | null,
) => {
	const [questions, setQuestions] = useState<ManualQuestionValue[]>([]);
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
	const loadRequestIdRef = useRef(0);
	const load = useCallback(() => {
		const loadRequestId = loadRequestIdRef.current + 1;
		loadRequestIdRef.current = loadRequestId;
		if (!enabled || manualId === null) {
			setQuestions([]);
			setErrorMessage(null);
			return;
		}
		fetchManualQuestions(fetch, manualId).then(
			(value) => {
				if (loadRequestIdRef.current !== loadRequestId) return;
				setQuestions(value);
				setErrorMessage(null);
			},
			(error: unknown) => {
				if (loadRequestIdRef.current !== loadRequestId) return;
				setQuestions([]);
				setErrorMessage(
					error instanceof Error ? error.message : "読み込めませんでした",
				);
			},
		);
	}, [enabled, manualId]);
	useEffect(() => {
		load();
	}, [load]);
	const reload = load;
	const ask = useCallback(
		async (input: {
			manualVersionNumber: number;
			stepNumber: number;
			questionText: string;
		}) => {
			if (manualId === null) return;
			await askManualQuestion(fetch, { manualId, ...input });
			reload();
		},
		[manualId, reload],
	);
	const answer = useCallback(
		async (manualQuestionId: string, answerText: string) => {
			await answerManualQuestion(fetch, { manualQuestionId, answerText });
			reload();
		},
		[reload],
	);
	return { questions, errorMessage, ask, answer };
};
