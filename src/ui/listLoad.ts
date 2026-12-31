import { ApiRequestError } from "./app/apiFetch";

export const LIST_LOAD_FAILED_MESSAGE =
	"一覧を読めませんでした。再読み込みしてください。";

export const ADMINISTRATION_LOAD_FAILED_MESSAGE = "読み込めませんでした";

export const requireOkResponse = (response: Response): Response => {
	if (!response.ok) {
		throw new ApiRequestError(response.status);
	}
	return response;
};
