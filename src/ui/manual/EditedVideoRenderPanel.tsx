import { Button } from "../../components/ui/button";

export type EditedVideoRenderStatus =
	| "idle"
	| "rendering"
	| "saving"
	| "failed";

export type EditedVideoRenderPanelProperties = {
	status: EditedVideoRenderStatus;
	canRender: boolean;
	errorMessage: string | null;
	onRender: () => void;
};

const statusLabel: Record<EditedVideoRenderStatus, string> = {
	idle: "",
	rendering: "描画中",
	saving: "保存中",
	failed: "失敗",
};

export function EditedVideoRenderPanel({
	status,
	canRender,
	errorMessage,
	onRender,
}: EditedVideoRenderPanelProperties) {
	const busy = status === "rendering" || status === "saving";
	return (
		<section aria-label="編集した動画" className="flex flex-col gap-2">
			<div className="flex items-center justify-between gap-2">
				<Button disabled={!canRender || busy} onClick={onRender} type="button">
					編集した動画を作る
				</Button>
				<output className="text-sm text-neutral-600">
					{statusLabel[status]}
				</output>
			</div>
			{status === "failed" && errorMessage !== null ? (
				<p className="text-sm text-red-700" role="alert">
					{errorMessage}
				</p>
			) : null}
		</section>
	);
}
