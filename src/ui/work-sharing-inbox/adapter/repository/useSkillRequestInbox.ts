import { useCallback, useEffect, useState } from "react";
import {
	answerManualQuestion,
	fetchUnansweredManualQuestions,
	type ManualQuestionValue,
} from "../../../skill/skillRequests";

const messageOf = (error: unknown): string =>
	error instanceof Error ? error.message : "読み込めませんでした";

export const useSkillRequestInbox = (enabled: boolean) => {
	const [questions, setQuestions] = useState<ManualQuestionValue[]>([]);
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
	const load = useCallback(() => {
		if (!enabled) return;
		fetchUnansweredManualQuestions(fetch).then(
			(unansweredQuestions) => setQuestions(unansweredQuestions),
			(error: unknown) => setErrorMessage(messageOf(error)),
		);
	}, [enabled]);
	useEffect(() => {
		load();
	}, [load]);
	const answer = useCallback(
		async (manualQuestionId: string, answerText: string) => {
			try {
				await answerManualQuestion(fetch, { manualQuestionId, answerText });
				setErrorMessage(null);
				load();
			} catch (error) {
				setErrorMessage(messageOf(error));
			}
		},
		[load],
	);
	return { questions, errorMessage, answer };
};
