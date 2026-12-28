import { Button } from "../../components/ui/button";
import { Textarea } from "../../components/ui/textarea";

export type ManualFeedbackFormProperties = {
	draftText: string;
	onDraftTextChange: (text: string) => void;
	onSubmit: () => void;
};

export function ManualFeedbackForm({
	draftText,
	onDraftTextChange,
	onSubmit,
}: ManualFeedbackFormProperties) {
	const canSubmit = draftText.trim() !== "";
	return (
		<section className="flex flex-col gap-3">
			<h2 className="text-base font-semibold">フィードバック</h2>
			<Textarea
				aria-label="フィードバック"
				placeholder="フィードバック"
				value={draftText}
				onChange={(event) => onDraftTextChange(event.target.value)}
			/>
			<div className="flex justify-end">
				<Button disabled={!canSubmit} onClick={onSubmit} type="button">
					送信
				</Button>
			</div>
		</section>
	);
}
