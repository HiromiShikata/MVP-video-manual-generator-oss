import { Mic, Send } from "lucide-react";
import { Button } from "../../../../components/ui/button";
import { cn } from "../../../../lib/utils";
import type { SharingConversationMessage } from "../../domain/WorkSharingSessionScreen";

export interface SharingConversationPanelProps {
	title: string;
	mode: "voice" | "chat";
	elapsedLabel: string;
	microphoneActive: boolean;
	messages: SharingConversationMessage[];
	aiReplyPending?: boolean;
	chatDraft: string;
	onChatDraftChange: (chatDraft: string) => void;
	onSendChatMessage: (messageText: string) => void;
	onTogglePause: () => void;
	pauseLabel: "一時停止" | "再開";
	onEndSharing: () => void;
	ended?: boolean;
}

export const SharingConversationPanel = ({
	title,
	mode,
	elapsedLabel,
	microphoneActive,
	messages,
	aiReplyPending = false,
	chatDraft,
	onChatDraftChange,
	onSendChatMessage,
	onTogglePause,
	pauseLabel,
	onEndSharing,
	ended = false,
}: SharingConversationPanelProps) => (
	<section className="flex h-full flex-col rounded-lg border border-neutral-200 bg-white">
		<header className="flex items-center justify-between border-b border-neutral-200 px-4 py-3">
			<h2 className="text-base font-bold text-neutral-950">{title}</h2>
			<div className="flex items-center gap-3 text-sm text-neutral-700">
				{mode === "voice" && !ended ? (
					<Mic
						aria-label={microphoneActive ? "マイク オン" : "マイク オフ"}
						className={cn(
							"h-4 w-4",
							microphoneActive ? "text-recording" : "text-neutral-400",
						)}
					/>
				) : null}
				<time>{elapsedLabel}</time>
			</div>
		</header>
		<ol className="flex flex-1 flex-col gap-3 overflow-y-auto p-4">
			{messages.map((message) => (
				<li
					key={message.sharingMessageId}
					className={cn(
						"flex max-w-[85%] flex-col gap-1 rounded-lg px-3 py-2 text-sm text-neutral-950",
						message.speaker === "ai"
							? "self-start bg-neutral-100"
							: "self-end bg-neutral-200",
					)}
				>
					<span className="text-xs text-neutral-500">
						{message.speaker === "ai" ? "AI" : message.speakerName}
					</span>
					<span className="whitespace-pre-line">{message.messageText}</span>
				</li>
			))}
			{aiReplyPending ? (
				<li className="self-start px-3 py-2 text-sm text-neutral-500">
					AI が返信を作成中
				</li>
			) : null}
		</ol>
		<footer className="flex flex-col gap-3 border-t border-neutral-200 p-4">
			{mode === "chat" && !ended ? (
				<form
					className="flex gap-2"
					onSubmit={(event) => {
						event.preventDefault();
						onSendChatMessage(chatDraft);
					}}
				>
					<input
						aria-label="メッセージ"
						placeholder="メッセージ"
						value={chatDraft}
						onChange={(event) => onChatDraftChange(event.target.value)}
						className="h-10 flex-1 rounded-md border border-neutral-300 bg-white px-3 text-sm text-neutral-950 placeholder:text-neutral-400"
					/>
					<Button type="submit" size="icon" aria-label="送信">
						<Send aria-hidden="true" className="h-4 w-4" />
					</Button>
				</form>
			) : null}
			<div className="flex justify-between gap-3">
				{mode === "voice" && !ended ? (
					<Button variant="outline" onClick={onTogglePause}>
						{pauseLabel}
					</Button>
				) : (
					<span />
				)}
				{ended ? (
					<span className="text-sm text-neutral-600">共有を終了しました</span>
				) : (
					<Button variant="default" onClick={onEndSharing}>
						共有を終える
					</Button>
				)}
			</div>
		</footer>
	</section>
);
