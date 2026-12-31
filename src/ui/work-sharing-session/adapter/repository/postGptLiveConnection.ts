import { apiFetch } from "../../../app/apiFetch";
export const gptLiveConnectionPath = (workSharingSessionId: string): string =>
	`/api/work-sharing-sessions/${encodeURIComponent(workSharingSessionId)}/gpt-live-connection`;

export const postGptLiveConnection = async (
	input: { workSharingSessionId: string; offerSdp: string },
	fetchFunction: typeof fetch = apiFetch,
): Promise<{ answerSdp: string }> => {
	const response = await fetchFunction(
		gptLiveConnectionPath(input.workSharingSessionId),
		{
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ offerSdp: input.offerSdp }),
		},
	);
	if (!response.ok)
		throw new Error(
			`GPT-Live connection failed with status ${response.status}`,
		);
	const body: unknown = await response.json();
	if (
		typeof body !== "object" ||
		body === null ||
		!("answerSdp" in body) ||
		typeof body.answerSdp !== "string"
	)
		throw new Error(
			"GPT-Live connection response did not contain an answer SDP",
		);
	return { answerSdp: body.answerSdp };
};
