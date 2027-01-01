import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { WorkListPageContainer } from "./WorkListPageContainer";

const workRow = (
	userStatistics: {
		userId: string;
		userDisplayName: string;
		dailyOccurrenceCount: number;
		dailyTimeSpentSeconds: number;
		workingTimeSharePercent: number;
	}[],
) => ({
	workId: "work-expense",
	workName: "経費精算のチェック",
	dailyOccurrenceCount: 6.1,
	dailyTimeSpentSeconds: 3480,
	userStatistics,
	manualStatus: "creating",
});

const workListBody = (rows: ReturnType<typeof workRow>[]) => ({
	status: "analyzed",
	analyzedAt: "2026-01-15T00:30:00.000Z",
	analyzedRecordingDayCount: 3,
	recorderCount: 2,
	rows,
});

const skillMapBody = {
	skills: [],
	organizations: [
		{ organizationId: "org-1", organizationName: "経理部" },
		{ organizationId: "org-2", organizationName: "営業部" },
	],
	people: [
		{ userId: "user-1", organizationId: "org-1" },
		{ userId: "user-2", organizationId: "org-2" },
	],
};

const mockApi = (rows: ReturnType<typeof workRow>[], posts: unknown[]) =>
	vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
		const requestUrl = input instanceof Request ? input.url : String(input);
		if (requestUrl.endsWith("/api/works"))
			return Response.json(workListBody(rows));
		if (requestUrl.endsWith("/api/skills") && init?.method === "POST") {
			posts.push(JSON.parse(String(init.body)));
			return Response.json(
				{ skillId: "skill-new", created: true },
				{ status: 201 },
			);
		}
		if (requestUrl.endsWith("/api/skills")) return Response.json(skillMapBody);
		throw new Error(`unexpected request ${requestUrl}`);
	});

const renderWithWorkSelected = async () => {
	render(<WorkListPageContainer skillMapEnabled />);
	await waitFor(() =>
		expect(
			screen.getByRole("checkbox", { name: "経費精算のチェックを選ぶ" }),
		).toBeInTheDocument(),
	);
	fireEvent.click(
		screen.getByRole("checkbox", { name: "経費精算のチェックを選ぶ" }),
	);
	fireEvent.click(screen.getByRole("button", { name: "スキルマップに追加" }));
	fireEvent.change(screen.getByLabelText("スキル"), {
		target: { value: "new" },
	});
	fireEvent.change(screen.getByLabelText("スキル名"), {
		target: { value: "経費精算" },
	});
};

const departmentGroup = () => screen.getByRole("group", { name: "部署" });

describe("WorkListPageContainer with the skill-map flag on", () => {
	beforeAll(async () => {
		mockApi([workRow([])], []);
		render(<WorkListPageContainer skillMapEnabled />);
		await screen.findByRole("checkbox", {
			name: "経費精算のチェックを選ぶ",
		});
		cleanup();
		vi.restoreAllMocks();
	});

	afterEach(() => vi.restoreAllMocks());

	it("selects a work and adds it as a new skill with the department the user checked", async () => {
		const posts: unknown[] = [];
		mockApi([workRow([])], posts);
		await renderWithWorkSelected();
		fireEvent.click(
			within(departmentGroup()).getByRole("checkbox", { name: "経理部" }),
		);
		fireEvent.click(screen.getByRole("button", { name: "追加" }));
		await waitFor(() =>
			expect(posts).toEqual([
				{
					skillName: "経費精算",
					workIds: ["work-expense"],
					organizationIds: ["org-1"],
				},
			]),
		);
	});

	it("preselects the department of the person who recorded the selected work", async () => {
		const posts: unknown[] = [];
		const rows = [
			workRow([
				{
					userId: "user-1",
					userDisplayName: "佐藤",
					dailyOccurrenceCount: 6.1,
					dailyTimeSpentSeconds: 3480,
					workingTimeSharePercent: 100,
				},
			]),
		];
		mockApi(rows, posts);
		await renderWithWorkSelected();
		await waitFor(() =>
			expect(
				within(departmentGroup()).getByRole("checkbox", { name: "経理部" }),
			).toBeChecked(),
		);
		await waitFor(() =>
			expect(
				within(departmentGroup()).getByRole("checkbox", { name: "営業部" }),
			).not.toBeChecked(),
		);
		fireEvent.click(screen.getByRole("button", { name: "追加" }));
		await waitFor(() =>
			expect(posts).toEqual([
				{
					skillName: "経費精算",
					workIds: ["work-expense"],
					organizationIds: ["org-1"],
				},
			]),
		);
	});

	it("keeps the add action disabled until a department is checked when no recorder resolves", async () => {
		const posts: unknown[] = [];
		mockApi([workRow([])], posts);
		await renderWithWorkSelected();
		expect(screen.getByRole("button", { name: "追加" })).toBeDisabled();
		fireEvent.click(
			within(departmentGroup()).getByRole("checkbox", { name: "営業部" }),
		);
		expect(screen.getByRole("button", { name: "追加" })).toBeEnabled();
		expect(posts).toEqual([]);
	});
});
