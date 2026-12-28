import { describe, expect, it } from "vitest";
import { joinWebmRecordingSegments } from "./joinWebmRecordingSegments";

const ebmlId = {
	cluster: [0x1f, 0x43, 0xb6, 0x75],
	segment: [0x18, 0x53, 0x80, 0x67],
	timestamp: [0xe7],
	simpleBlock: [0xa3],
	blockGroup: [0xa0],
	block: [0xa1],
} as const;

const concatBytes = (...parts: number[][]): Uint8Array =>
	Uint8Array.from(parts.flat());

const element = (
	id: readonly number[],
	payload: number[],
	unknownSize = false,
): number[] => [
	...id,
	...(unknownSize
		? [0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]
		: [0x80 + payload.length]),
	...payload,
];

const signedTimestamp = (timestamp: number): number[] => [
	(timestamp >> 8) & 0xff,
	timestamp & 0xff,
];

const asciiBytes = (value: string): number[] =>
	Array.from(value).map((character) => character.charCodeAt(0));

const unsignedIntegerBytes = (value: number): number[] => {
	const width = value <= 0xff ? 1 : value <= 0xffff ? 2 : 3;
	return Array.from(
		{ length: width },
		(_, index) => (value >> (8 * (width - index - 1))) & 0xff,
	);
};

const trackEntry = (
	trackNumber: number,
	trackType: number,
	codecId: string,
): number[] =>
	element(
		[0xae],
		[
			...element([0xd7], unsignedIntegerBytes(trackNumber)),
			...element([0x83], [trackType]),
			...element([0x86], asciiBytes(codecId)),
		],
	);

const tracks = (...entries: number[][]): number[] => entries.flat();

const vp8OpusTracks = (
	vp8TrackNumber: number,
	opusTrackNumber: number,
): number[] =>
	tracks(
		trackEntry(vp8TrackNumber, 0x02, "V_VP8"),
		trackEntry(opusTrackNumber, 0x01, "A_OPUS"),
	);

const unsignedTimestamp = (timestamp: number): number[] => {
	const width = timestamp <= 0xff ? 1 : timestamp <= 0xffff ? 2 : 3;
	return Array.from(
		{ length: width },
		(_, index) => (timestamp >> (8 * (width - index - 1))) & 0xff,
	);
};

const simpleBlock = (relativeTimestamp: number, payload: number[]): number[] =>
	element(ebmlId.simpleBlock, [
		0x81,
		...signedTimestamp(relativeTimestamp),
		0x80,
		...payload,
	]);

const simpleBlockOnTrack = (
	trackNumber: number,
	relativeTimestamp: number,
	payload: number[],
	trackNumberWidth = 1,
): number[] =>
	element(ebmlId.simpleBlock, [
		...(() => {
			const encodedTrackNumber = Array.from(
				{ length: trackNumberWidth },
				(_, index) =>
					(trackNumber >> (8 * (trackNumberWidth - index - 1))) & 0xff,
			);
			encodedTrackNumber[0] |= 1 << (8 - trackNumberWidth);
			return encodedTrackNumber;
		})(),
		...signedTimestamp(relativeTimestamp),
		0x80,
		...payload,
	]);

const blockGroup = (relativeTimestamp: number, payload: number[]): number[] =>
	element(
		ebmlId.blockGroup,
		element(ebmlId.block, [
			0x81,
			...signedTimestamp(relativeTimestamp),
			0x00,
			...payload,
		]),
	);

const cluster = (
	timestamp: number,
	blocks: Array<{
		relativeTimestamp: number;
		payload: number[];
		grouped?: boolean;
	}>,
): number[] =>
	element(
		ebmlId.cluster,
		[
			...element(ebmlId.timestamp, unsignedTimestamp(timestamp)),
			...blocks.flatMap((block) =>
				block.grouped
					? blockGroup(block.relativeTimestamp, block.payload)
					: simpleBlock(block.relativeTimestamp, block.payload),
			),
		],
		true,
	) as number[];

const webmFile = (
	clusters: number[][],
	info: number[] = [0x11],
	tracks: number[] = [0x22],
): Uint8Array =>
	concatBytes(
		element([0x1a, 0x45, 0xdf, 0xa3], [0x42, 0x86]),
		element(
			ebmlId.segment,
			[
				...element([0x15, 0x49, 0xa9, 0x66], info),
				...element([0x16, 0x54, 0xae, 0x6b], tracks),
				...clusters.flat(),
			],
			true,
		),
	);

const clusterWithTimestamp = (
	timestamp: number,
	blocks: Array<{
		relativeTimestamp: number;
		payload: number[];
		grouped?: boolean;
	}>,
): Uint8Array =>
	concatBytes(
		element(
			ebmlId.cluster,
			[
				...element(ebmlId.timestamp, unsignedTimestamp(timestamp)),
				...blocks.flatMap((block) =>
					block.grouped
						? blockGroup(block.relativeTimestamp, block.payload)
						: simpleBlock(block.relativeTimestamp, block.payload),
				),
			],
			true,
		),
	);

const clusterWithTrackNumbers = (
	timestamp: number,
	blocks: Array<{
		trackNumber: number;
		relativeTimestamp: number;
		payload: number[];
		trackNumberWidth?: number;
	}>,
): number[] =>
	element(
		ebmlId.cluster,
		[
			...element(ebmlId.timestamp, unsignedTimestamp(timestamp)),
			...blocks.flatMap((block) =>
				simpleBlockOnTrack(
					block.trackNumber,
					block.relativeTimestamp,
					block.payload,
					block.trackNumberWidth,
				),
			),
		],
		true,
	);

describe("joinWebmRecordingSegments", () => {
	it.each([
		{
			name: "returns empty output for empty input",
			segments: [],
			expected: [],
		},
		{
			name: "appends continuation chunks byte for byte",
			segments: [
				webmFile([cluster(3, [{ relativeTimestamp: 0, payload: [0x31] }])]),
				Uint8Array.from([0x99, 0xaa]),
			],
			expected: Array.from(
				concatBytes(
					Array.from(
						webmFile([cluster(3, [{ relativeTimestamp: 0, payload: [0x31] }])]),
					),
					[0x99, 0xaa],
				),
			),
		},
		{
			name: "keeps the first file unchanged and appends adjusted clusters from later files",
			segments: [
				webmFile([
					cluster(10, [
						{ relativeTimestamp: -2, payload: [0x41] },
						{ relativeTimestamp: 5, payload: [0x42], grouped: true },
					]),
				]),
				webmFile(
					[
						cluster(7, [
							{ relativeTimestamp: -1, payload: [0x51] },
							{ relativeTimestamp: 4, payload: [0x52] },
						]),
					],
					[0x33],
					[0x44],
				),
			],
			expected: Array.from(
				concatBytes(
					Array.from(
						webmFile([
							cluster(10, [
								{ relativeTimestamp: -2, payload: [0x41] },
								{ relativeTimestamp: 5, payload: [0x42], grouped: true },
							]),
						]),
					),
					Array.from(
						clusterWithTimestamp(23, [
							{ relativeTimestamp: -1, payload: [0x51] },
							{ relativeTimestamp: 4, payload: [0x52] },
						]),
					),
				),
			),
		},
		{
			name: "joins a later header chunk with a continuation split inside a block",
			segments: (() => {
				const laterFile = webmFile([
					cluster(4, [
						{ relativeTimestamp: 2, payload: [0x61, 0x62, 0x63, 0x64] },
					]),
				]);
				const splitAt = laterFile.length - 2;
				return [
					webmFile([cluster(1, [{ relativeTimestamp: 0, payload: [0x71] }])]),
					laterFile.slice(0, splitAt),
					laterFile.slice(splitAt),
				];
			})(),
			expected: Array.from(
				concatBytes(
					Array.from(
						webmFile([cluster(1, [{ relativeTimestamp: 0, payload: [0x71] }])]),
					),
					Array.from(
						clusterWithTimestamp(6, [
							{ relativeTimestamp: 2, payload: [0x61, 0x62, 0x63, 0x64] },
						]),
					),
				),
			),
		},
		{
			name: "ignores a later file that has no clusters",
			segments: [
				webmFile([cluster(1, [{ relativeTimestamp: 0, payload: [0x81] }])]),
				webmFile([]),
			],
			expected: Array.from(
				webmFile([cluster(1, [{ relativeTimestamp: 0, payload: [0x81] }])]),
			),
		},
		{
			name: "adjusts every cluster in a later file from all prior clusters",
			segments: [
				webmFile([
					cluster(10, [{ relativeTimestamp: -2, payload: [0x91] }]),
					cluster(1062, [{ relativeTimestamp: 5, payload: [0x92] }]),
					cluster(2075, [{ relativeTimestamp: 0, payload: [0x93] }]),
				]),
				webmFile([
					cluster(4, [{ relativeTimestamp: 1, payload: [0xa1] }]),
					cluster(70000, [{ relativeTimestamp: -3, payload: [0xa2] }]),
					cluster(8, [{ relativeTimestamp: 10, payload: [0xa3] }]),
				]),
			],
			expected: Array.from(
				concatBytes(
					Array.from(
						webmFile([
							cluster(10, [{ relativeTimestamp: -2, payload: [0x91] }]),
							cluster(1062, [{ relativeTimestamp: 5, payload: [0x92] }]),
							cluster(2075, [{ relativeTimestamp: 0, payload: [0x93] }]),
						]),
					),
					Array.from(
						clusterWithTimestamp(2080, [
							{ relativeTimestamp: 1, payload: [0xa1] },
						]),
					),
					Array.from(
						clusterWithTimestamp(72076, [
							{ relativeTimestamp: -3, payload: [0xa2] },
						]),
					),
					Array.from(
						clusterWithTimestamp(2084, [
							{ relativeTimestamp: 10, payload: [0xa3] },
						]),
					),
				),
			),
		},
		{
			name: "carries the cumulative offset through three standalone files",
			segments: [
				webmFile([cluster(1062, [{ relativeTimestamp: 0, payload: [0xb1] }])]),
				webmFile([cluster(2075, [{ relativeTimestamp: 0, payload: [0xb2] }])]),
				webmFile([cluster(70000, [{ relativeTimestamp: 0, payload: [0xb3] }])]),
			],
			expected: Array.from(
				concatBytes(
					Array.from(
						webmFile([
							cluster(1062, [{ relativeTimestamp: 0, payload: [0xb1] }]),
						]),
					),
					Array.from(
						clusterWithTimestamp(3138, [
							{ relativeTimestamp: 0, payload: [0xb2] },
						]),
					),
					Array.from(
						clusterWithTimestamp(73139, [
							{ relativeTimestamp: 0, payload: [0xb3] },
						]),
					),
				),
			),
		},
		{
			name: "remaps inverted track numbers across three files",
			segments: [
				webmFile(
					[
						clusterWithTrackNumbers(10, [
							{ trackNumber: 1, relativeTimestamp: 0, payload: [0xc1] },
							{ trackNumber: 2, relativeTimestamp: 1, payload: [0xc2] },
						]),
					],
					[0x11],
					vp8OpusTracks(1, 2),
				),
				webmFile(
					[
						clusterWithTrackNumbers(5, [
							{ trackNumber: 2, relativeTimestamp: 0, payload: [0xd1] },
							{ trackNumber: 1, relativeTimestamp: 1, payload: [0xd2] },
						]),
					],
					[0x22],
					tracks(trackEntry(2, 0x02, "V_VP8"), trackEntry(1, 0x01, "A_OPUS")),
				),
				webmFile(
					[
						clusterWithTrackNumbers(7, [
							{ trackNumber: 2, relativeTimestamp: 0, payload: [0xe1] },
							{ trackNumber: 1, relativeTimestamp: 1, payload: [0xe2] },
						]),
					],
					[0x33],
					tracks(trackEntry(2, 0x02, "V_VP8"), trackEntry(1, 0x01, "A_OPUS")),
				),
			],
			expected: Array.from(
				concatBytes(
					Array.from(
						webmFile(
							[
								clusterWithTrackNumbers(10, [
									{ trackNumber: 1, relativeTimestamp: 0, payload: [0xc1] },
									{ trackNumber: 2, relativeTimestamp: 1, payload: [0xc2] },
								]),
							],
							[0x11],
							vp8OpusTracks(1, 2),
						),
					),
					Array.from(
						clusterWithTrackNumbers(17, [
							{ trackNumber: 1, relativeTimestamp: 0, payload: [0xd1] },
							{ trackNumber: 2, relativeTimestamp: 1, payload: [0xd2] },
						]),
					),
					Array.from(
						clusterWithTrackNumbers(26, [
							{ trackNumber: 1, relativeTimestamp: 0, payload: [0xe1] },
							{ trackNumber: 2, relativeTimestamp: 1, payload: [0xe2] },
						]),
					),
				),
			),
		},
		{
			name: "remaps inverted track numbers across two files",
			segments: [
				webmFile(
					[
						clusterWithTrackNumbers(10, [
							{ trackNumber: 1, relativeTimestamp: 0, payload: [0xf1] },
						]),
					],
					[0x44],
					vp8OpusTracks(1, 2),
				),
				webmFile(
					[
						clusterWithTrackNumbers(5, [
							{ trackNumber: 2, relativeTimestamp: 0, payload: [0xf2] },
						]),
					],
					[0x55],
					tracks(trackEntry(2, 0x02, "V_VP8"), trackEntry(1, 0x01, "A_OPUS")),
				),
			],
			expected: Array.from(
				concatBytes(
					Array.from(
						webmFile(
							[
								clusterWithTrackNumbers(10, [
									{ trackNumber: 1, relativeTimestamp: 0, payload: [0xf1] },
								]),
							],
							[0x44],
							vp8OpusTracks(1, 2),
						),
					),
					Array.from(
						clusterWithTrackNumbers(16, [
							{ trackNumber: 1, relativeTimestamp: 0, payload: [0xf2] },
						]),
					),
				),
			),
		},
		{
			name: "preserves a two-byte block track vint when the remapped number fits",
			segments: [
				webmFile(
					[
						clusterWithTrackNumbers(1, [
							{ trackNumber: 1, relativeTimestamp: 0, payload: [0xa1] },
						]),
					],
					[0x44],
					vp8OpusTracks(200, 1),
				),
				webmFile(
					[
						clusterWithTrackNumbers(4, [
							{
								trackNumber: 2,
								trackNumberWidth: 2,
								relativeTimestamp: 0,
								payload: [0xa2],
							},
						]),
					],
					[0x55],
					tracks(trackEntry(2, 0x02, "V_VP8"), trackEntry(1, 0x01, "A_OPUS")),
				),
			],
			expected: Array.from(
				concatBytes(
					Array.from(
						webmFile(
							[
								clusterWithTrackNumbers(1, [
									{ trackNumber: 1, relativeTimestamp: 0, payload: [0xa1] },
								]),
							],
							[0x44],
							vp8OpusTracks(200, 1),
						),
					),
					Array.from(
						clusterWithTrackNumbers(6, [
							{
								trackNumber: 200,
								trackNumberWidth: 2,
								relativeTimestamp: 0,
								payload: [0xa2],
							},
						]),
					),
				),
			),
		},
	])("$name", ({ segments, expected }) => {
		expect(joinWebmRecordingSegments(segments)).toEqual({
			status: "ok",
			bytes: Uint8Array.from(expected),
		});
	});

	it.each([
		{
			name: "rejects a truncated later segment",
			segments: (() => {
				const laterFile = webmFile([
					cluster(4, [{ relativeTimestamp: 2, payload: [0x61, 0x62] }]),
				]);
				return [
					webmFile([cluster(1, [{ relativeTimestamp: 0, payload: [0x71] }])]),
					laterFile.slice(0, -2),
				];
			})(),
			expected: {
				status: "error",
				reason: "unreadableWebm",
				segmentPosition: 2,
				byteOffset: 46,
			},
		},
		{
			name: "rejects a truncated first segment when joining two files",
			segments: (() => {
				const firstFile = webmFile([
					cluster(1, [{ relativeTimestamp: 0, payload: [0x71, 0x72] }]),
				]);
				return [
					firstFile.slice(0, -2),
					webmFile([cluster(4, [{ relativeTimestamp: 2, payload: [0x61] }])]),
				];
			})(),
			expected: {
				status: "error",
				reason: "unreadableWebm",
				segmentPosition: 1,
				byteOffset: 46,
			},
		},
		{
			name: "rejects an unreadable standalone file after a headerless leading run",
			segments: (() => {
				const standaloneFile = webmFile([
					cluster(4, [{ relativeTimestamp: 2, payload: [0x61, 0x62] }]),
				]);
				return [Uint8Array.from([0x99]), standaloneFile.slice(0, -2)];
			})(),
			expected: {
				status: "error",
				reason: "unreadableWebm",
				segmentPosition: 2,
				byteOffset: 46,
			},
		},
		{
			name: "rejects a later file with an unmatched codec track",
			segments: [
				webmFile(
					[cluster(1, [{ relativeTimestamp: 0, payload: [0x81] }])],
					[0x11],
					vp8OpusTracks(1, 2),
				),
				webmFile(
					[
						clusterWithTrackNumbers(4, [
							{ trackNumber: 1, relativeTimestamp: 0, payload: [0x91] },
						]),
					],
					[0x22],
					tracks(
						trackEntry(1, 0x02, "V_VP8"),
						trackEntry(2, 0x01, "A_PCM/INT/LIT"),
					),
				),
			],
			expected: {
				status: "error",
				reason: "unreadableWebm",
				segmentPosition: 2,
				byteOffset: 45,
			},
		},
		{
			name: "rejects a remapped block track number that does not fit its vint width",
			segments: (() => {
				const firstFile = webmFile(
					[
						clusterWithTrackNumbers(1, [
							{ trackNumber: 1, relativeTimestamp: 0, payload: [0x81] },
						]),
					],
					[0x11],
					vp8OpusTracks(200, 1),
				);
				const secondCluster = clusterWithTrackNumbers(4, [
					{ trackNumber: 2, relativeTimestamp: 0, payload: [0x91] },
				]);
				const secondFile = webmFile(
					[secondCluster],
					[0x22],
					tracks(trackEntry(2, 0x02, "V_VP8"), trackEntry(1, 0x01, "A_OPUS")),
				);
				return [firstFile, secondFile];
			})(),
			expected: (() => {
				const secondCluster = clusterWithTrackNumbers(4, [
					{ trackNumber: 2, relativeTimestamp: 0, payload: [0x91] },
				]);
				const secondFile = webmFile(
					[secondCluster],
					[0x22],
					tracks(trackEntry(2, 0x02, "V_VP8"), trackEntry(1, 0x01, "A_OPUS")),
				);
				return {
					status: "error",
					reason: "unreadableWebm",
					segmentPosition: 2,
					byteOffset:
						secondFile.length -
						secondCluster.length +
						secondCluster.indexOf(ebmlId.simpleBlock[0]),
				};
			})(),
		},
	])("$name", ({ segments, expected }) => {
		expect(joinWebmRecordingSegments(segments)).toEqual(expected);
	});

	it("passes a single truncated file through unchanged", () => {
		const truncatedFile = webmFile([
			cluster(4, [{ relativeTimestamp: 2, payload: [0x61, 0x62] }]),
		]).slice(0, -2);

		expect(joinWebmRecordingSegments([truncatedFile])).toEqual({
			status: "ok",
			bytes: truncatedFile,
		});
	});
});
