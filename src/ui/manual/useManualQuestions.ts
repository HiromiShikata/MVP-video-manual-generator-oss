import { useCallback, useEffect, useState } from "react";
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
	const load = useCallback(() => {
		if (!enabled || manualId === null) {
			setQuestions([]);
			return;
		}
		fetchManualQuestions(fetch, manualId).then(setQuestions, () =>
			setQuestions([]),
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
	return { questions, ask, answer };
};
