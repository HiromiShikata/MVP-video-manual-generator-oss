import { describe, expect, it } from "vitest";
import {
	type MediaStreamLike,
	type MediaTrackLike,
	type PeerConnectionLike,
	connectGptLiveVoice,
} from "./connectGptLiveVoice";
import { postGptLiveConnection } from "./postGptLiveConnection";

const createTrack = (
	name: string,
	log: string[],
): MediaTrackLike & { name: string } => ({
	name,
	stop: () => {
		log.push(`stop:${name}`);
	},
});

const createStream = (tracks: MediaTrackLike[]): MediaStreamLike => ({
	getTracks: () => tracks,
});

const createFakePeerConnection = (
	log: string[],
	offerSdp: string | undefined = "offer-sdp",
): PeerConnectionLike => ({
	ontrack: null,
	addTrack: (track) => {
		log.push(`addTrack:${(track as MediaTrackLike & { name: string }).name}`);
	},
	createOffer: async () => ({ sdp: offerSdp }),
	setLocalDescription: async (description) => {
		log.push(`local:${description.type}:${description.sdp}`);
	},
	setRemoteDescription: async (description) => {
		log.push(`remote:${description.type}:${description.sdp}`);
	},
	close: () => {
		log.push("close");
	},
});

describe("connectGptLiveVoice", () => {
	it("adds the microphone, sends the offer to the server, and applies the answer", async () => {
		const log: string[] = [];
		const connection = await connectGptLiveVoice({
			createPeerConnection: () => createFakePeerConnection(log),
			getMicrophoneStream: async () => createStream([createTrack("mic", log)]),
			postGptLiveConnection: async (input) => {
				log.push(`post:${input.offerSdp}`);
				return { answerSdp: "answer-sdp" };
			},
			attachRemoteAudio: () => {
				log.push("attach");
			},
		});
		expect(log).toEqual([
			"addTrack:mic",
			"local:offer:offer-sdp",
			"post:offer-sdp",
			"remote:answer:answer-sdp",
		]);
		connection.close();
		expect(log.slice(-2)).toEqual(["stop:mic", "close"]);
	});

	it("stops the microphone and closes the peer connection when posting fails", async () => {
		const log: string[] = [];
		await expect(
			connectGptLiveVoice({
				createPeerConnection: () => createFakePeerConnection(log),
				getMicrophoneStream: async () =>
					createStream([createTrack("mic", log)]),
				postGptLiveConnection: async () => {
					throw new Error("GPT-Live connection failed with status 503");
				},
				attachRemoteAudio: () => undefined,
			}),
		).rejects.toThrow("GPT-Live connection failed with status 503");
		expect(log.slice(-2)).toEqual(["stop:mic", "close"]);
	});

	it("rejects an empty offer without contacting the server", async () => {
		const log: string[] = [];
		let posted = false;
		await expect(
			connectGptLiveVoice({
				createPeerConnection: () => createFakePeerConnection(log, ""),
				getMicrophoneStream: async () => createStream([]),
				postGptLiveConnection: async () => {
					posted = true;
					return { answerSdp: "unused" };
				},
				attachRemoteAudio: () => undefined,
			}),
		).rejects.toThrow("The browser did not create an SDP offer");
		expect(posted).toBe(false);
		expect(log).toEqual(["close"]);
	});

	it("attaches the remote audio stream that the peer connection receives", async () => {
		const log: string[] = [];
		const attached: MediaStreamLike[] = [];
		const remoteStream = createStream([]);
		const peers: PeerConnectionLike[] = [];
		await connectGptLiveVoice({
			createPeerConnection: () => {
				const peer = createFakePeerConnection(log);
				peers.push(peer);
				return peer;
			},
			getMicrophoneStream: async () => createStream([]),
			postGptLiveConnection: async () => ({ answerSdp: "answer-sdp" }),
			attachRemoteAudio: (stream) => {
				attached.push(stream);
			},
		});
		peers[0]?.ontrack?.({ streams: [remoteStream] });
		expect(attached).toEqual([remoteStream]);
	});
});

describe("postGptLiveConnection", () => {
	it("posts the offer to the session route and returns the answer", async () => {
		const calls: { url: string; body: string }[] = [];
		const fakeFetch = (async (url: string, init?: RequestInit) => {
			calls.push({ url, body: String(init?.body) });
			return Response.json({ answerSdp: "answer-sdp" });
		}) as typeof fetch;
		const result = await postGptLiveConnection(
			{ workSharingSessionId: "session 1", offerSdp: "offer-sdp" },
			fakeFetch,
		);
		expect(result).toEqual({ answerSdp: "answer-sdp" });
		expect(calls).toEqual([
			{
				url: "/api/work-sharing-sessions/session%201/gpt-live-connection",
				body: JSON.stringify({ offerSdp: "offer-sdp" }),
			},
		]);
	});

	it("throws the status when the server rejects the offer", async () => {
		const fakeFetch = (async () =>
			new Response("{}", { status: 409 })) as typeof fetch;
		await expect(
			postGptLiveConnection(
				{ workSharingSessionId: "session-1", offerSdp: "offer-sdp" },
				fakeFetch,
			),
		).rejects.toThrow("GPT-Live connection failed with status 409");
	});

	it("throws when the response has no answer SDP", async () => {
		const fakeFetch = (async () =>
			Response.json({ other: true })) as typeof fetch;
		await expect(
			postGptLiveConnection(
				{ workSharingSessionId: "session-1", offerSdp: "offer-sdp" },
				fakeFetch,
			),
		).rejects.toThrow(
			"GPT-Live connection response did not contain an answer SDP",
		);
	});
});
