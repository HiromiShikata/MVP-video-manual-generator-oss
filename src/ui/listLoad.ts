import { ApiRequestError } from "./app/apiFetch";

export const LIST_LOAD_FAILED_MESSAGE =
	"一覧を読めませんでした。再読み込みしてください。";

export const requireOkResponseWhen =
	(enabled: boolean) =>
	(response: Response): Response => {
		if (enabled && !response.ok) {
			throw new ApiRequestError(response.status);
		}
		return response;
	};
