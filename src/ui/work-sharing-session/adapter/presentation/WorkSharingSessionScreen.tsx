import { Play } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../../../../lib/utils";
import type {
	SharingConversationMessage,
	SharingSessionMethod,
	SharingSessionMode,
} from "../../domain/WorkSharingSessionScreen";
import { SharingConversationPanel } from "./SharingConversationPanel";

export interface WorkSharingSessionScreenProps {
	breadcrumbTitle: string;
	sharingMode: SharingSessionMode;
	sharingMethod: SharingSessionMethod;
	onChangeSharingMethod: (sharingMethod: SharingSessionMethod) => void;
	mediaSlot: ReactNode | null;
	timelineStartLabel: string;
	timelineEndLabel: string;
	timelineProgressPercent: number;
	messages: SharingConversationMessage[];
	aiReplyPending?: boolean;
	elapsedLabel: string;
	microphoneActive: boolean;
	paused: boolean;
	chatDraft: string;
	onChatDraftChange: (chatDraft: string) => void;
	onSendChatMessage: (messageText: string) => void;
	onTogglePause: () => void;
	onEndSharing: () => void;
	ended?: boolean;
}

const sharingMethodOptions: { value: SharingSessionMethod; label: string }[] = [
	{ value: "newScreenShare", label: "画面共有で説明" },
	{ value: "replayRecording", label: "録画を再生して説明" },
];

export const WorkSharingSessionScreen = ({
	breadcrumbTitle,
	sharingMode,
	sharingMethod,
	onChangeSharingMethod,
	mediaSlot,
	timelineStartLabel,
	timelineEndLabel,
	timelineProgressPercent,
	messages,
	aiReplyPending = false,
	elapsedLabel,
	microphoneActive,
	paused,
	chatDraft,
	onChatDraftChange,
	onSendChatMessage,
	onTogglePause,
	onEndSharing,
	ended = false,
}: WorkSharingSessionScreenProps) => (
	<div className="flex min-w-0 flex-col gap-4">
		<nav aria-label="パンくず" className="text-sm text-neutral-500">
			依頼 <span aria-hidden="true">›</span> {breadcrumbTitle}
		</nav>
		<div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
			<div className="flex min-w-0 flex-col gap-4">
				{!ended ? (
					<fieldset className="inline-flex w-fit rounded-md border border-neutral-300 p-1">
						<legend className="sr-only">説明の方法</legend>
						{sharingMethodOptions.map((option) => (
							<label
								key={option.value}
								className={cn(
									"cursor-pointer rounded px-3 py-1.5 text-sm",
									sharingMethod === option.value
										? "bg-neutral-100 font-bold text-neutral-950"
										: "text-neutral-600",
								)}
							>
								<input
									type="radio"
									name="sharing-method"
									value={option.value}
									checked={sharingMethod === option.value}
									onChange={() => onChangeSharingMethod(option.value)}
									className="sr-only"
								/>
								{option.label}
							</label>
						))}
					</fieldset>
				) : null}
				<div className="flex aspect-video items-center justify-center rounded-lg bg-neutral-900">
					{mediaSlot ?? (
						<span className="flex h-16 w-16 items-center justify-center rounded-full bg-neutral-800 text-white">
							<Play aria-hidden="true" className="h-7 w-7" />
						</span>
					)}
				</div>
				<div className="flex items-center gap-3 text-xs text-neutral-500">
					<span>{timelineStartLabel}</span>
					<div className="h-1.5 flex-1 rounded-full bg-neutral-200">
						<div
							className="h-1.5 rounded-full bg-neutral-500"
							style={{ width: `${timelineProgressPercent}%` }}
						/>
					</div>
					<span>{timelineEndLabel}</span>
				</div>
			</div>
			<SharingConversationPanel
				title={sharingMode === "voice" ? "話して共有" : "チャットで共有"}
				mode={sharingMode}
				elapsedLabel={elapsedLabel}
				microphoneActive={microphoneActive}
				messages={messages}
				aiReplyPending={aiReplyPending}
				chatDraft={chatDraft}
				onChatDraftChange={onChatDraftChange}
				onSendChatMessage={onSendChatMessage}
				onTogglePause={onTogglePause}
				pauseLabel={paused ? "再開" : "一時停止"}
				onEndSharing={onEndSharing}
				ended={ended}
			/>
		</div>
	</div>
);
