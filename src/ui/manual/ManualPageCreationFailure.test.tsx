// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ManualPage } from "./index";

const respond = (body: unknown, status = 200) =>
	Promise.resolve(Response.json(body, { status }));

const fallback =
	"手順書を作れなかったため、少し時間をおいて、もう一度作ってください。";
const sceneMissing =
	"録画にこの業務の場面がないため、録画の解析が終わってから、もう一度作ってください。";

const stubApi = (generate: () => Promise<Response>) => {
	const state = {
		summaries: [] as unknown[],
		failures: [
			{ workId: "work-1", workName: "経費精算", reason: "unexpectedError" },
		] as unknown[],
	};
	const fetchStub = vi.fn((input: string, init?: RequestInit) => {
		if (input === "/api/manual-creation-failures")
			return respond(state.failures);
		if (input === "/api/works/work-1/manual" && init?.method === "POST")
			return generate();
		return respond(state.summaries);
	});
	vi.stubGlobal("fetch", fetchStub);
	return { state, fetchStub };
};

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

describe("ManualPage first creation failure", () => {
	it("turns the failed work into a manual row after a successful retry", async () => {
		let finish: (response: Response) => void = () => undefined;
		const { state } = stubApi(
			() =>
				new Promise<Response>((resolve) => {
					finish = resolve;
				}),
		);
		render(<ManualPage creationFailureEnabled />);

		expect(await screen.findByText(fallback)).toBeTruthy();
		expect(screen.queryByText("マニュアルはまだありません")).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "もう一度作る" }));
		expect(
			(screen.getByRole("button", { name: "作成中" }) as HTMLButtonElement)
				.disabled,
		).toBe(true);

		state.summaries = [
			{ manualId: "manual-1", workId: "work-1", workName: "経費精算" },
		];
		state.failures = [];
		finish(
			Response.json(
				{ manualId: "manual-1", manualVersionNumber: 1 },
				{ status: 201 },
			),
		);

		expect(
			await screen.findByRole("button", { name: "経費精算" }),
		).toBeTruthy();
		expect(screen.queryByText("作成に失敗")).toBeNull();
	});

	it("shows the new reason after a retry that fails", async () => {
		const { state } = stubApi(() => {
			state.failures = [
				{ workId: "work-1", workName: "経費精算", reason: "noOccurrences" },
			];
			return respond({ error: "noOccurrences" }, 422);
		});
		render(<ManualPage creationFailureEnabled />);

		fireEvent.click(
			await screen.findByRole("button", { name: "もう一度作る" }),
		);

		expect(await screen.findByText(sceneMissing)).toBeTruthy();
		expect(screen.getByRole("button", { name: "もう一度作る" })).toBeTruthy();
		expect(screen.queryByRole("alert")).toBeNull();
	});

	it("reports a retry the server refuses", async () => {
		stubApi(() => respond({ error: "notAllowed" }, 403));
		render(<ManualPage creationFailureEnabled />);

		fireEvent.click(
			await screen.findByRole("button", { name: "もう一度作る" }),
		);

		expect(await screen.findByRole("alert")).toBeTruthy();
	});

	it("reports failures that cannot be loaded", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn((input: string) =>
				input === "/api/manual-creation-failures"
					? respond({ error: "internalError" }, 500)
					: respond([]),
			),
		);
		render(<ManualPage creationFailureEnabled />);

		expect(await screen.findByRole("alert")).toBeTruthy();
	});

	it("reports a list that cannot be reloaded after a retry", async () => {
		let retried = false;
		vi.stubGlobal(
			"fetch",
			vi.fn((input: string, init?: RequestInit) => {
				if (init?.method === "POST") {
					retried = true;
					return respond({ error: "unexpectedError" }, 422);
				}
				if (retried) return respond({ error: "internalError" }, 500);
				return respond(
					input === "/api/manual-creation-failures"
						? [{ workId: "work-1", workName: "経費精算", reason: "other" }]
						: [],
				);
			}),
		);
		render(<ManualPage creationFailureEnabled />);

		fireEvent.click(
			await screen.findByRole("button", { name: "もう一度作る" }),
		);

		expect(await screen.findByRole("alert")).toBeTruthy();
		expect(screen.getByRole("button", { name: "もう一度作る" })).toBeTruthy();
	});

	it("does not request or show failures when the flag is off", async () => {
		const { fetchStub } = stubApi(() => respond({}));
		render(<ManualPage />);

		expect(await screen.findByText("マニュアルはまだありません")).toBeTruthy();
		expect(screen.queryByText("作成に失敗")).toBeNull();
		expect(fetchStub.mock.calls.map(([input]) => input)).toEqual([
			"/api/manuals",
		]);
	});
});
