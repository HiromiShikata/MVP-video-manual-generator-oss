export type ManualVideoPlayerProperties = {
	src: string | null;
};

export function ManualVideoPlayer({ src }: ManualVideoPlayerProperties) {
	if (src === null) return <p className="text-sm text-neutral-500">動画なし</p>;
	return (
		<video
			aria-label="手順の動画"
			className="w-full rounded bg-black"
			controls
			preload="metadata"
			src={src}
		>
			<track kind="captions" />
		</video>
	);
}
