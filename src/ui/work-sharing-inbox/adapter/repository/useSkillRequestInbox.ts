import { useCallback, useEffect, useState } from "react";
import {
	answerManualQuestion,
	fetchUnansweredManualQuestions,
	fetchUnansweredSkillSharingRequests,
	type ManualQuestionValue,
	type SkillSharingRequestValue,
} from "../../../skill/skillRequests";

const messageOf = (error: unknown): string =>
	error instanceof Error ? error.message : "読み込めませんでした";

export const useSkillRequestInbox = (enabled: boolean) => {
	const [sharingRequests, setSharingRequests] = useState<
		SkillSharingRequestValue[]
	>([]);
	const [questions, setQuestions] = useState<ManualQuestionValue[]>([]);
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
	const load = useCallback(() => {
		if (!enabled) return;
		Promise.all([
			fetchUnansweredSkillSharingRequests(fetch),
			fetchUnansweredManualQuestions(fetch),
		]).then(
			([requests, unansweredQuestions]) => {
				setSharingRequests(requests);
				setQuestions(unansweredQuestions);
			},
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
	return { sharingRequests, questions, errorMessage, answer };
};
