import { Mic } from "lucide-react";
import { Button } from "../../components/ui/button";

export type RecordingControlProperties = {
	status: "idle" | "recording" | "unsupported";
	startedAtIso?: string;
	elapsedSeconds?: number;
	microphoneOn?: boolean;
	saving?: boolean;
	onStart: () => void;
	onStop: () => void;
};

const formatElapsedSeconds = (elapsedSeconds: number): string => {
	const hours = Math.floor(elapsedSeconds / 3600)
		.toString()
		.padStart(2, "0");
	const minutes = Math.floor((elapsedSeconds % 3600) / 60)
		.toString()
		.padStart(2, "0");
	const seconds = Math.floor(elapsedSeconds % 60)
		.toString()
		.padStart(2, "0");
	return `${hours}:${minutes}:${seconds}`;
};

export function RecordingControl({
	status,
	elapsedSeconds = 0,
	microphoneOn = false,
	saving = false,
	onStart,
	onStop,
}: RecordingControlProperties) {
	if (status === "unsupported")
		return (
			<div className="flex items-center gap-2">
				<span className="text-sm text-neutral-500">
					パソコンの Chrome か Edge で録画できます
				</span>
			</div>
		);
	if (status === "idle")
		return (
			<Button variant="outline" disabled={saving} onClick={onStart}>
				録画を開始
			</Button>
		);
	return (
		<div className="flex items-center gap-3 rounded-md border border-neutral-200 bg-white px-3 py-1.5 text-sm text-neutral-950 shadow-sm">
			<span className="flex items-center gap-2 font-medium">
				<span
					aria-hidden="true"
					className="h-2.5 w-2.5 rounded-full bg-red-600"
				/>
				録画中
			</span>
			<span className="tabular-nums">
				{formatElapsedSeconds(elapsedSeconds)}
			</span>
			<Mic
				aria-label="マイク"
				className={
					microphoneOn ? "h-4 w-4 text-neutral-950" : "h-4 w-4 text-neutral-400"
				}
			/>
			<Button variant="outline" size="sm" onClick={onStop}>
				停止
			</Button>
		</div>
	);
}
