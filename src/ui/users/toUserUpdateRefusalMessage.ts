const userUpdateRefusalMessages: Record<string, string> = {
	cannotStopSelf: "自分自身は停止できません",
	cannotStopLastActiveOwner: "利用中の最後の Owner は停止できません",
};

export const toUserUpdateRefusalMessage = (body: {
	error?: string;
	message?: string;
}): string =>
	(body.error === undefined
		? undefined
		: userUpdateRefusalMessages[body.error]) ??
	body.message ??
	"保存できませんでした";
