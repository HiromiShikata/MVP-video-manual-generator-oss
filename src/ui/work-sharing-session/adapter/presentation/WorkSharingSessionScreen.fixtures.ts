import type { SharingConversationMessage } from "../../domain/WorkSharingSessionScreen";

export const approvedDesignConversation: SharingConversationMessage[] = [
	{
		sharingMessageId: "message-1",
		speaker: "ai",
		speakerName: "AI",
		messageText: "最初にどのファイルを開きますか？",
		spokenAt: "2026-12-21T14:00:10Z",
	},
	{
		sharingMessageId: "message-2",
		speaker: "user",
		speakerName: "利用者 A",
		messageText: "サンプルの発言 A です。",
		spokenAt: "2026-12-21T14:00:30Z",
	},
	{
		sharingMessageId: "message-3",
		speaker: "ai",
		speakerName: "AI",
		messageText: "確認時に気を付けている点はありますか？",
		spokenAt: "2026-12-21T14:01:05Z",
	},
	{
		sharingMessageId: "message-4",
		speaker: "user",
		speakerName: "利用者 A",
		messageText:
			"サンプルの発言 B は次の日に確定するので、\n確定後に反映します。",
		spokenAt: "2026-12-21T14:01:40Z",
	},
];
