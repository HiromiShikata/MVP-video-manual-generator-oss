const ebmlMagic = Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3]);
const segmentElementId = 0x18538067;
const clusterElementId = 0x1f43b675;
const segmentLevelElementIds = new Set([
	0x114d9b74,
	0x1549a966,
	0x1654ae6b,
	clusterElementId,
	0x1043a770,
	0x1c53bb6b,
	0x1941a469,
	0x1254c367,
]);
const timestampElementId = 0xe7;
const simpleBlockElementId = 0xa3;
const blockGroupElementId = 0xa0;
const blockElementId = 0xa1;

type EbmlElementHeader = {
	idStart: number;
	idEnd: number;
	payloadStart: number;
	payloadEnd: number;
	sizeStart: number;
	sizeEnd: number;
	unknownSize: boolean;
};

type ParsedCluster = {
	header: EbmlElementHeader;
	timestamp: bigint;
	blockRelativeTimestamps: number[];
};

type ParseResult =
	| { clusters: ParsedCluster[]; errorOffset: null }
	| { clusters: ParsedCluster[]; errorOffset: number };

type TrackDefinition = { number: number; codecId: string; byteOffset: number };
type RewriteResult = { bytes: Uint8Array } | { errorOffset: number };

const startsWithEbmlMagic = (bytes: Uint8Array): boolean => {
	if (bytes.byteLength < ebmlMagic.byteLength) return false;
	for (let index = 0; index < ebmlMagic.byteLength; index += 1) {
		if (bytes[index] !== ebmlMagic[index]) return false;
	}
	return true;
};

const vintWidth = (firstByte: number): number => {
	let marker = 0x80;
	for (let width = 1; width <= 8; width += 1) {
		if ((firstByte & marker) !== 0) return width;
		marker >>= 1;
	}
	return 0;
};

const readUnsignedVint = (
	bytes: Uint8Array,
	offset: number,
	limit: number,
): { width: number; value: number; unknownSize: boolean } | null => {
	if (offset >= limit) return null;
	const width = vintWidth(bytes[offset]);
	if (width === 0 || offset + width > limit) return null;
	const marker = 1 << (8 - width);
	let value = bytes[offset] & (marker - 1);
	for (let index = 1; index < width; index += 1)
		value = value * 256 + bytes[offset + index];
	const unknownSize = value === 2 ** (7 * width) - 1;
	return { width, value, unknownSize };
};

const readElementHeader = (
	bytes: Uint8Array,
	offset: number,
	limit: number,
): EbmlElementHeader | null => {
	if (offset >= limit) return null;
	const idWidth = vintWidth(bytes[offset]);
	if (idWidth === 0 || idWidth > 4 || offset + idWidth >= limit) return null;
	const sizeStart = offset + idWidth;
	const size = readUnsignedVint(bytes, sizeStart, limit);
	if (size === null) return null;
	const payloadStart = sizeStart + size.width;
	const payloadEnd = size.unknownSize ? limit : payloadStart + size.value;
	if (payloadEnd > limit) return null;
	return {
		idStart: offset,
		idEnd: sizeStart,
		payloadStart,
		payloadEnd,
		sizeStart,
		sizeEnd: payloadStart,
		unknownSize: size.unknownSize,
	};
};

const elementId = (bytes: Uint8Array, header: EbmlElementHeader): number => {
	let id = 0;
	for (let index = header.idStart; index < header.idEnd; index += 1)
		id = id * 256 + bytes[index];
	return id;
};

const readUnsignedInteger = (
	bytes: Uint8Array,
	start: number,
	end: number,
): bigint => {
	let value = 0n;
	for (let index = start; index < end; index += 1)
		value = value * 256n + BigInt(bytes[index]);
	return value;
};

const readSignedTimestamp = (
	bytes: Uint8Array,
	start: number,
	end: number,
): number | null => {
	if (end - start < 2) return null;
	const value = bytes[start] * 256 + bytes[start + 1];
	return value >= 0x8000 ? value - 0x10000 : value;
};

const readBlockRelativeTimestamp = (
	bytes: Uint8Array,
	header: EbmlElementHeader,
): number | null => {
	const track = readUnsignedVint(bytes, header.payloadStart, header.payloadEnd);
	if (track === null || track.unknownSize) return null;
	const timestampStart = header.payloadStart + track.width;
	return readSignedTimestamp(bytes, timestampStart, header.payloadEnd);
};

const parseCluster = (
	bytes: Uint8Array,
	header: EbmlElementHeader,
):
	| { cluster: ParsedCluster; errorOffset: null }
	| { cluster: null; errorOffset: number } => {
	let timestamp = 0n;
	let hasTimestamp = false;
	const blockRelativeTimestamps: number[] = [];
	let offset = header.payloadStart;
	while (offset < header.payloadEnd) {
		const child = readElementHeader(bytes, offset, header.payloadEnd);
		if (child === null) return { cluster: null, errorOffset: offset };
		const childId = elementId(bytes, child);
		if (childId === timestampElementId) {
			if (child.payloadStart === child.payloadEnd)
				return { cluster: null, errorOffset: child.idStart };
			timestamp = readUnsignedInteger(
				bytes,
				child.payloadStart,
				child.payloadEnd,
			);
			hasTimestamp = true;
		} else if (childId === simpleBlockElementId) {
			const relativeTimestamp = readBlockRelativeTimestamp(bytes, child);
			if (relativeTimestamp === null)
				return { cluster: null, errorOffset: child.idStart };
			blockRelativeTimestamps.push(relativeTimestamp);
		} else if (childId === blockGroupElementId) {
			let groupOffset = child.payloadStart;
			while (groupOffset < child.payloadEnd) {
				const groupChild = readElementHeader(
					bytes,
					groupOffset,
					child.payloadEnd,
				);
				if (groupChild === null)
					return { cluster: null, errorOffset: groupOffset };
				if (elementId(bytes, groupChild) === blockElementId) {
					const relativeTimestamp = readBlockRelativeTimestamp(
						bytes,
						groupChild,
					);
					if (relativeTimestamp === null)
						return { cluster: null, errorOffset: groupChild.idStart };
					blockRelativeTimestamps.push(relativeTimestamp);
				}
				groupOffset = groupChild.payloadEnd;
			}
		}
		offset = child.payloadEnd;
	}
	if (!hasTimestamp) return { cluster: null, errorOffset: header.idStart };
	return {
		cluster: { header, timestamp, blockRelativeTimestamps },
		errorOffset: null,
	};
};

const findUnknownSizeClusterEnd = (
	bytes: Uint8Array,
	start: number,
	limit: number,
): { end: number; errorOffset: null } | { end: null; errorOffset: number } => {
	let offset = start;
	while (offset < limit) {
		const child = readElementHeader(bytes, offset, limit);
		if (child === null) return { end: null, errorOffset: offset };
		if (segmentLevelElementIds.has(elementId(bytes, child)))
			return { end: offset, errorOffset: null };
		if (child.unknownSize) return { end: null, errorOffset: offset };
		offset = child.payloadEnd;
	}
	return { end: limit, errorOffset: null };
};

const findSegmentClusters = (bytes: Uint8Array): ParseResult => {
	const clusters: ParsedCluster[] = [];
	let offset = 0;
	while (offset < bytes.byteLength) {
		const element = readElementHeader(bytes, offset, bytes.byteLength);
		if (element === null) return { clusters, errorOffset: offset };
		if (elementId(bytes, element) === segmentElementId) {
			let segmentOffset = element.payloadStart;
			while (segmentOffset < element.payloadEnd) {
				const child = readElementHeader(
					bytes,
					segmentOffset,
					element.payloadEnd,
				);
				if (child === null) return { clusters, errorOffset: segmentOffset };
				if (elementId(bytes, child) === clusterElementId) {
					const clusterEndResult = child.unknownSize
						? findUnknownSizeClusterEnd(
								bytes,
								child.payloadStart,
								element.payloadEnd,
							)
						: { end: child.payloadEnd, errorOffset: null };
					if (clusterEndResult.errorOffset !== null)
						return { clusters, errorOffset: clusterEndResult.errorOffset };
					const parsedCluster = parseCluster(bytes, {
						...child,
						payloadEnd: clusterEndResult.end,
					});
					if (parsedCluster.errorOffset !== null)
						return { clusters, errorOffset: parsedCluster.errorOffset };
					clusters.push(parsedCluster.cluster);
					segmentOffset = clusterEndResult.end;
					continue;
				}
				segmentOffset = child.payloadEnd;
			}
		}
		offset = element.payloadEnd;
	}
	return { clusters, errorOffset: null };
};

const findSegmentTracks = (bytes: Uint8Array): TrackDefinition[] => {
	const tracks: TrackDefinition[] = [];
	let offset = 0;
	while (offset < bytes.byteLength) {
		const element = readElementHeader(bytes, offset, bytes.byteLength);
		if (element === null) return tracks;
		if (elementId(bytes, element) === segmentElementId) {
			let segmentOffset = element.payloadStart;
			while (segmentOffset < element.payloadEnd) {
				const child = readElementHeader(
					bytes,
					segmentOffset,
					element.payloadEnd,
				);
				if (child === null) return tracks;
				if (elementId(bytes, child) === 0x1654ae6b) {
					let trackOffset = child.payloadStart;
					while (trackOffset < child.payloadEnd) {
						const trackEntry = readElementHeader(
							bytes,
							trackOffset,
							child.payloadEnd,
						);
						if (trackEntry === null) return tracks;
						if (elementId(bytes, trackEntry) === 0xae) {
							let trackNumber: number | null = null;
							let codecId: string | null = null;
							let entryOffset = trackEntry.payloadStart;
							while (entryOffset < trackEntry.payloadEnd) {
								const entryChild = readElementHeader(
									bytes,
									entryOffset,
									trackEntry.payloadEnd,
								);
								if (entryChild === null) break;
								const entryChildId = elementId(bytes, entryChild);
								if (
									entryChildId === 0xd7 &&
									entryChild.payloadStart < entryChild.payloadEnd
								)
									trackNumber = Number(
										readUnsignedInteger(
											bytes,
											entryChild.payloadStart,
											entryChild.payloadEnd,
										),
									);
								if (entryChildId === 0x86)
									codecId = String.fromCharCode(
										...bytes.slice(
											entryChild.payloadStart,
											entryChild.payloadEnd,
										),
									);
								entryOffset = entryChild.payloadEnd;
							}
							if (trackNumber !== null && codecId !== null)
								tracks.push({
									number: trackNumber,
									codecId,
									byteOffset: trackEntry.idStart,
								});
						}
						trackOffset = trackEntry.payloadEnd;
					}
				}
				segmentOffset = child.payloadEnd;
			}
		}
		offset = element.payloadEnd;
	}
	return tracks;
};

const concatenateBytes = (parts: Uint8Array[]): Uint8Array => {
	const totalByteLength = parts.reduce(
		(total, part) => total + part.byteLength,
		0,
	);
	const result = new Uint8Array(totalByteLength);
	let offset = 0;
	for (const part of parts) {
		result.set(part, offset);
		offset += part.byteLength;
	}
	return result;
};

const encodeElementSize = (payloadByteLength: number): Uint8Array => {
	let width = 1;
	while (width < 8 && payloadByteLength > 2 ** (7 * width) - 2) width += 1;
	const encoded = new Uint8Array(width);
	let value = payloadByteLength;
	for (let index = width - 1; index >= 0; index -= 1) {
		encoded[index] = value & 0xff;
		value = Math.floor(value / 256);
	}
	encoded[0] |= 1 << (8 - width);
	return encoded;
};

const encodeTimestamp = (timestamp: bigint): Uint8Array => {
	const width =
		timestamp <= 0xffn
			? 1
			: timestamp <= 0xffffn
				? 2
				: timestamp <= 0xffffffn
					? 3
					: timestamp <= 0xffffffffn
						? 4
						: 8;
	const encoded = new Uint8Array(width);
	let value = timestamp;
	for (let index = width - 1; index >= 0; index -= 1) {
		encoded[index] = Number(value & 0xffn);
		value >>= 8n;
	}
	return encoded;
};

const rewriteBlockTrackNumber = (
	bytes: Uint8Array,
	header: EbmlElementHeader,
	trackNumberMap: Map<number, number>,
): RewriteResult => {
	const track = readUnsignedVint(bytes, header.payloadStart, header.payloadEnd);
	if (track === null || track.unknownSize)
		return { bytes: bytes.slice(header.idStart, header.payloadEnd) };
	const mappedTrackNumber = trackNumberMap.get(track.value);
	if (mappedTrackNumber === undefined || mappedTrackNumber === track.value)
		return { bytes: bytes.slice(header.idStart, header.payloadEnd) };
	if (mappedTrackNumber > 2 ** (7 * track.width) - 2)
		return { errorOffset: header.idStart };
	const output = bytes.slice(header.idStart, header.payloadEnd);
	const trackOffset = header.payloadStart - header.idStart;
	const marker = 1 << (8 - track.width);
	let value = mappedTrackNumber;
	for (let index = track.width - 1; index >= 0; index -= 1) {
		output[trackOffset + index] = value & 0xff;
		value = Math.floor(value / 256);
	}
	output[trackOffset] = (output[trackOffset] & (marker - 1)) | marker;
	return { bytes: output };
};

const rewriteBlockGroup = (
	bytes: Uint8Array,
	header: EbmlElementHeader,
	trackNumberMap: Map<number, number>,
): RewriteResult => {
	const output = bytes.slice(header.idStart, header.payloadEnd);
	let offset = header.payloadStart;
	while (offset < header.payloadEnd) {
		const child = readElementHeader(bytes, offset, header.payloadEnd);
		if (child === null) break;
		if (elementId(bytes, child) === blockElementId) {
			const rewritten = rewriteBlockTrackNumber(bytes, child, trackNumberMap);
			if ("errorOffset" in rewritten) return rewritten;
			output.set(rewritten.bytes, child.idStart - header.idStart);
		}
		offset = child.payloadEnd;
	}
	return { bytes: output };
};

const rewriteCluster = (
	bytes: Uint8Array,
	cluster: ParsedCluster,
	adjustedTimestamp: bigint,
	trackNumberMap: Map<number, number> = new Map(),
): RewriteResult => {
	const timestampElement = (() => {
		let offset = cluster.header.payloadStart;
		while (offset < cluster.header.payloadEnd) {
			const child = readElementHeader(bytes, offset, cluster.header.payloadEnd);
			if (child === null) break;
			if (elementId(bytes, child) === timestampElementId) return child;
			offset = child.payloadEnd;
		}
		return null;
	})();
	if (timestampElement === null)
		return {
			bytes: bytes.slice(cluster.header.idStart, cluster.header.payloadEnd),
		};
	const encodedTimestamp = encodeTimestamp(adjustedTimestamp);
	const timestampElementByteLength =
		timestampElement.idEnd -
		timestampElement.idStart +
		encodeElementSize(encodedTimestamp.byteLength).byteLength +
		encodedTimestamp.byteLength;
	const oldTimestampElementByteLength =
		timestampElement.payloadEnd - timestampElement.idStart;
	const newPayloadByteLength =
		cluster.header.payloadEnd -
		cluster.header.payloadStart +
		timestampElementByteLength -
		oldTimestampElementByteLength;
	const encodedClusterSize = cluster.header.unknownSize
		? bytes.slice(cluster.header.sizeStart, cluster.header.sizeEnd)
		: encodeElementSize(newPayloadByteLength);
	const output = new Uint8Array(
		cluster.header.idEnd -
			cluster.header.idStart +
			encodedClusterSize.byteLength +
			newPayloadByteLength,
	);
	let outputOffset = 0;
	output.set(
		bytes.slice(cluster.header.idStart, cluster.header.idEnd),
		outputOffset,
	);
	outputOffset += cluster.header.idEnd - cluster.header.idStart;
	output.set(encodedClusterSize, outputOffset);
	outputOffset += encodedClusterSize.byteLength;
	let inputOffset = cluster.header.payloadStart;
	while (inputOffset < cluster.header.payloadEnd) {
		const child = readElementHeader(
			bytes,
			inputOffset,
			cluster.header.payloadEnd,
		);
		if (child === null) break;
		if (child.idStart === timestampElement.idStart) {
			const childId = bytes.slice(child.idStart, child.idEnd);
			output.set(childId, outputOffset);
			outputOffset += childId.byteLength;
			const encodedTimestampSize = encodeElementSize(
				encodedTimestamp.byteLength,
			);
			output.set(encodedTimestampSize, outputOffset);
			outputOffset += encodedTimestampSize.byteLength;
			output.set(encodedTimestamp, outputOffset);
			outputOffset += encodedTimestamp.byteLength;
		} else {
			const childResult =
				elementId(bytes, child) === simpleBlockElementId
					? rewriteBlockTrackNumber(bytes, child, trackNumberMap)
					: elementId(bytes, child) === blockGroupElementId
						? rewriteBlockGroup(bytes, child, trackNumberMap)
						: { bytes: bytes.slice(child.idStart, child.payloadEnd) };
			if ("errorOffset" in childResult) return childResult;
			output.set(childResult.bytes, outputOffset);
			outputOffset += childResult.bytes.byteLength;
		}
		inputOffset = child.payloadEnd;
	}
	return { bytes: output };
};

const highestAbsoluteBlockTimestamp = (
	clusters: ParsedCluster[],
	baseOffset: bigint,
): bigint | null => {
	let highest: bigint | null = null;
	for (const cluster of clusters) {
		for (const relativeTimestamp of cluster.blockRelativeTimestamps) {
			const absoluteTimestamp =
				cluster.timestamp + baseOffset + BigInt(relativeTimestamp);
			if (highest === null || absoluteTimestamp > highest)
				highest = absoluteTimestamp;
		}
	}
	return highest;
};

export type WebmRecordingSegmentsJoinResult =
	| { status: "ok"; bytes: Uint8Array }
	| {
			status: "error";
			reason: "unreadableWebm";
			segmentPosition: number;
			byteOffset: number;
	  };

export const joinWebmRecordingSegments = (
	segmentBytes: Uint8Array[],
): WebmRecordingSegmentsJoinResult => {
	if (segmentBytes.length === 0)
		return { status: "ok", bytes: new Uint8Array(0) };
	const fileGroups: { chunks: Uint8Array[]; headerPosition: number | null }[] =
		[];
	let currentGroup: Uint8Array[] = [];
	let currentHeaderPosition: number | null = null;
	let hasStandaloneFile = false;
	for (const [index, segment] of segmentBytes.entries()) {
		if (startsWithEbmlMagic(segment) && currentGroup.length > 0) {
			fileGroups.push({
				chunks: currentGroup,
				headerPosition: currentHeaderPosition,
			});
			currentGroup = [];
			currentHeaderPosition = null;
		}
		if (startsWithEbmlMagic(segment)) {
			hasStandaloneFile = true;
			currentHeaderPosition = index + 1;
		}
		currentGroup.push(segment);
	}
	fileGroups.push({
		chunks: currentGroup,
		headerPosition: currentHeaderPosition,
	});
	if (fileGroups.length > 1 && fileGroups[0].headerPosition === null) {
		fileGroups[1] = {
			chunks: [...fileGroups[0].chunks, ...fileGroups[1].chunks],
			headerPosition: fileGroups[1].headerPosition,
		};
		fileGroups.shift();
	}
	if (
		!hasStandaloneFile ||
		(fileGroups.length === 1 && fileGroups[0].headerPosition === 1)
	)
		return { status: "ok", bytes: concatenateBytes(segmentBytes) };
	const firstFile = concatenateBytes(fileGroups[0].chunks);
	const firstHeaderChunkIndex =
		fileGroups[0].chunks.findIndex(startsWithEbmlMagic);
	const firstHeaderOffset = fileGroups[0].chunks
		.slice(0, firstHeaderChunkIndex)
		.reduce((total, chunk) => total + chunk.byteLength, 0);
	const firstStandaloneFile = firstFile.slice(firstHeaderOffset);
	const firstResult = findSegmentClusters(firstStandaloneFile);
	if (firstResult.errorOffset !== null)
		return {
			status: "error",
			reason: "unreadableWebm",
			segmentPosition: fileGroups[0].headerPosition ?? 1,
			byteOffset: firstResult.errorOffset,
		};
	const outputParts: Uint8Array[] = [firstFile];
	let highestTimestamp = highestAbsoluteBlockTimestamp(
		firstResult.clusters,
		0n,
	);
	for (let groupIndex = 1; groupIndex < fileGroups.length; groupIndex += 1) {
		const file = concatenateBytes(fileGroups[groupIndex].chunks);
		const result = findSegmentClusters(file);
		if (result.errorOffset !== null)
			return {
				status: "error",
				reason: "unreadableWebm",
				segmentPosition: fileGroups[groupIndex].headerPosition ?? 1,
				byteOffset: result.errorOffset,
			};
		const clusters = result.clusters;
		const firstTracks = findSegmentTracks(firstStandaloneFile);
		const firstTrackNumbersByCodecId = new Map<string, number>();
		for (const track of firstTracks)
			if (!firstTrackNumbersByCodecId.has(track.codecId))
				firstTrackNumbersByCodecId.set(track.codecId, track.number);
		const trackNumberMap = new Map<number, number>();
		for (const track of findSegmentTracks(file)) {
			const firstTrackNumber = firstTrackNumbersByCodecId.get(track.codecId);
			if (firstTrackNumber === undefined)
				return {
					status: "error",
					reason: "unreadableWebm",
					segmentPosition: fileGroups[groupIndex].headerPosition ?? 1,
					byteOffset: track.byteOffset,
				};
			trackNumberMap.set(track.number, firstTrackNumber);
		}
		const baseOffset = (highestTimestamp ?? 0n) + 1n;
		const rewrittenClusters: Uint8Array[] = [];
		for (const cluster of clusters) {
			const rewrittenCluster = rewriteCluster(
				file,
				cluster,
				cluster.timestamp + baseOffset,
				trackNumberMap,
			);
			if ("errorOffset" in rewrittenCluster)
				return {
					status: "error",
					reason: "unreadableWebm",
					segmentPosition: fileGroups[groupIndex].headerPosition ?? 1,
					byteOffset: rewrittenCluster.errorOffset,
				};
			rewrittenClusters.push(rewrittenCluster.bytes);
		}
		outputParts.push(...rewrittenClusters);
		const fileHighestTimestamp = highestAbsoluteBlockTimestamp(
			clusters,
			baseOffset,
		);
		if (
			fileHighestTimestamp !== null &&
			(highestTimestamp === null || fileHighestTimestamp > highestTimestamp)
		)
			highestTimestamp = fileHighestTimestamp;
	}
	return { status: "ok", bytes: concatenateBytes(outputParts) };
};
