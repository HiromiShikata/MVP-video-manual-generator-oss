export interface MediaTrackLike {
	stop(): void;
}

export interface MediaStreamLike {
	getTracks(): MediaTrackLike[];
}

export interface PeerConnectionLike {
	ontrack: ((event: { streams: MediaStreamLike[] }) => void) | null;
	addTrack(track: MediaTrackLike, stream: MediaStreamLike): void;
	createOffer(): Promise<{ sdp?: string }>;
	setLocalDescription(description: {
		type: "offer";
		sdp: string;
	}): Promise<void>;
	setRemoteDescription(description: {
		type: "answer";
		sdp: string;
	}): Promise<void>;
	close(): void;
}

export interface GptLiveVoiceDependencies {
	createPeerConnection: () => PeerConnectionLike;
	getMicrophoneStream: () => Promise<MediaStreamLike>;
	postGptLiveConnection: (input: {
		offerSdp: string;
	}) => Promise<{ answerSdp: string }>;
	attachRemoteAudio: (stream: MediaStreamLike) => void;
}

export interface GptLiveVoiceConnection {
	close: () => void;
}

export const connectGptLiveVoice = async (
	dependencies: GptLiveVoiceDependencies,
): Promise<GptLiveVoiceConnection> => {
	const peerConnection = dependencies.createPeerConnection();
	const microphoneStream = await dependencies.getMicrophoneStream();
	const stopEverything = (): void => {
		for (const track of microphoneStream.getTracks()) track.stop();
		peerConnection.close();
	};
	try {
		for (const track of microphoneStream.getTracks())
			peerConnection.addTrack(track, microphoneStream);
		peerConnection.ontrack = (event) => {
			const [remoteStream] = event.streams;
			if (remoteStream !== undefined)
				dependencies.attachRemoteAudio(remoteStream);
		};
		const offer = await peerConnection.createOffer();
		if (offer.sdp === undefined || offer.sdp === "")
			throw new Error("The browser did not create an SDP offer");
		await peerConnection.setLocalDescription({ type: "offer", sdp: offer.sdp });
		const answer = await dependencies.postGptLiveConnection({
			offerSdp: offer.sdp,
		});
		await peerConnection.setRemoteDescription({
			type: "answer",
			sdp: answer.answerSdp,
		});
	} catch (error) {
		stopEverything();
		throw error;
	}
	return { close: stopEverything };
};
