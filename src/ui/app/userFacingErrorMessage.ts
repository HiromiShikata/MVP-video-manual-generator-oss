import { ApiRequestError } from "./apiFetch";

export const actionFailedMessage =
	"操作できませんでした。もう一度操作してください。";
const screenShareRefusedMessage =
	"画面共有が許可されなかったため、録画を始められませんでした。もう一度録画を始め、共有する画面を選んでください。";
const requestNotOpenedMessage =
	"依頼が見つからないか、開けませんでした。一覧からもう一度開いてください。";
const networkFailedMessage =
	"通信に失敗しました。通信環境を確かめて、もう一度操作してください。";

export const userFacingErrorMessage = (
	error: unknown,
	fallback: string,
): string => {
	if (error instanceof AggregateError && error.errors.length > 0)
		return userFacingErrorMessage(error.errors[0], fallback);
	if (error instanceof DOMException && error.name === "NotAllowedError")
		return screenShareRefusedMessage;
	if (error instanceof ApiRequestError && error.status === 404)
		return requestNotOpenedMessage;
	if (error instanceof TypeError) return networkFailedMessage;
	return fallback;
};
