export const LIST_LOAD_FAILED_MESSAGE = "読み込めませんでした";

export const requireOkResponse = (response: Response): Response => {
	if (!response.ok) {
		throw new Error(`Request failed with status ${response.status}`);
	}
	return response;
};
