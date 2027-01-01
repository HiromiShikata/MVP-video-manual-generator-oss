import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { UserSkillsPage, type UserSkillsPageProps } from "./UserSkillsPage";
import { userSkillsSample, userSkillsSampleHistory } from "./userSkillsSamples";

const props = (
	overrides: Partial<UserSkillsPageProps> = {},
): UserSkillsPageProps => ({
	userName: "林 翔太",
	organizationName: "総務部",
	isViewer: true,
	skills: userSkillsSample,
	assessmentHistory: userSkillsSampleHistory,
	onSelfReport: () => {},
	...overrides,
});

describe("UserSkillsPage", () => {
	it("shows the viewer heading and the name with the organization", () => {
		render(
			<UserSkillsPage {...props({ skills: [], assessmentHistory: [] })} />,
		);
		expect(screen.getByRole("heading", { name: "自分のスキル" })).toBeTruthy();
		expect(screen.getByText("林 翔太 ・ 総務部")).toBeTruthy();
	});

	it("shows the confirmation date with the assessor and the self-report level with its date", () => {
		render(<UserSkillsPage {...props()} />);
		const table = screen.getAllByRole("table")[0];
		const cashRow = within(table)
			.getByRole("rowheader", { name: "入金の消込" })
			.closest("tr");
		if (cashRow === null) throw new Error("row for 入金の消込 is missing");
		expect(within(cashRow).getByText(/2027\/01\/07 渡辺 大輔/)).toBeTruthy();
		const selfReportCell = Array.from(cashRow.querySelectorAll("td")).find(
			(cell) => cell.textContent?.includes("2026/12/28"),
		);
		if (selfReportCell === null) throw new Error("self-report cell is missing");
		expect(selfReportCell).toHaveTextContent("一人でできる");
		expect(selfReportCell).toHaveTextContent("2026/12/28");
		expect(selfReportCell).not.toHaveTextContent("申告");
	});

	it("keeps long skill-column values unbroken", () => {
		render(<UserSkillsPage {...props()} />);
		const table = screen.getAllByRole("table")[0];
		for (const value of [
			"請求書の登録",
			"経費精算の確認",
			"マニュアル なし",
			"渡辺 大輔",
			"録画しながらあと 1 回行う",
		]) {
			for (const match of within(table).getAllByText(value))
				expect(match).toHaveClass("whitespace-nowrap");
		}
	});

	it("uses the specified skill and history table headers", () => {
		render(<UserSkillsPage {...props()} />);
		expect(
			within(screen.getAllByRole("table")[0])
				.getAllByRole("columnheader")
				.map((header) => header.textContent?.trim()),
		).toEqual(["業務", "習熟度", "記録からの候補", "次にすること", "申告", ""]);
		expect(
			within(screen.getAllByRole("table")[1]).getByRole("columnheader", {
				name: "習熟度",
			}),
		).toBeTruthy();
		expect(
			within(screen.getAllByRole("table")[1]).queryByRole("columnheader", {
				name: "段階",
			}),
		).toBeNull();
	});

	it("uses the specified terms in narrow-screen skill cards", () => {
		const { container } = render(<UserSkillsPage {...props()} />);
		const cards = container.querySelector('ul[aria-hidden="true"]');
		if (cards === null) throw new Error("skill cards are missing");
		expect(cards.textContent).toContain("記録からの候補");
		expect(cards.textContent).toContain("次にすること");
		expect(cards.textContent).toContain("行った回数");
		expect(cards.textContent).toContain("1回の時間");
		expect(cards.textContent).not.toMatch(/録画(?!しながら)/);
	});

	it("shows the manual-less note on a skill without a manual", () => {
		render(<UserSkillsPage {...props()} />);
		expect(screen.getAllByText("マニュアル なし").length).toBeGreaterThan(0);
	});

	it("shows the assessment history table with date, work, kind, level and recorder", () => {
		render(<UserSkillsPage {...props()} />);
		const history = screen.getAllByRole("table")[1];
		expect(
			within(history).getByRole("columnheader", { name: "記録者" }),
		).toBeTruthy();
		expect(within(history).getByText("渡辺 大輔")).toBeTruthy();
		expect(within(history).getByText("確認")).toBeTruthy();
		expect(within(history).getByText("申告")).toBeTruthy();
	});

	it("renders every assessment history entry and uses words for levels", () => {
		render(<UserSkillsPage {...props()} />);
		const history = screen.getAllByRole("table")[1];
		for (const entry of userSkillsSampleHistory) {
			const assessedDate = entry.assessedAt.slice(0, 10).replaceAll("-", "/");
			const assessmentKind =
				entry.assessmentKind === "supervisorConfirmation" ? "確認" : "申告";
			const entryRow = within(history).getByRole("row", {
				name: new RegExp(`${assessedDate}.*${assessmentKind}`),
			});
			expect(
				within(entryRow).getByText(entry.skillName, { exact: true }),
			).toBeTruthy();
		}
		expect(
			within(history).getByRole("row", {
				name: /2026\/12\/28.*入金の消込.*申告.*一人でできる/,
			}),
		).toBeTruthy();
		expect(screen.queryByText(/^1$/)).toBeNull();
		expect(screen.queryByText(/^2$/)).toBeNull();
		expect(screen.queryByText(/^3$/)).toBeNull();
		expect(screen.queryByText(/^4$/)).toBeNull();
	});

	it("declares at least sixteen pixels for skill tables", () => {
		render(<UserSkillsPage {...props()} />);
		expect(screen.getAllByRole("table")[0]).toHaveClass("text-base");
	});

	it("shows the self-report button only to the viewer and reports the skill", () => {
		const onSelfReport = vi.fn();
		const { unmount } = render(<UserSkillsPage {...props({ onSelfReport })} />);
		fireEvent.click(screen.getAllByRole("button", { name: "申告する" })[0]);
		expect(onSelfReport).toHaveBeenCalledWith("skill-invoice");
		unmount();

		render(<UserSkillsPage {...props({ isViewer: false })} />);
		expect(screen.queryByRole("button", { name: "申告する" })).toBeNull();
	});

	it("keeps the heading with an empty state and an empty history", () => {
		render(
			<UserSkillsPage {...props({ skills: [], assessmentHistory: [] })} />,
		);
		expect(screen.getByRole("heading", { name: "自分のスキル" })).toBeTruthy();
		expect(screen.getByText("スキルがありません")).toBeTruthy();
		expect(screen.getByText("履歴がありません")).toBeTruthy();
	});

	it("does not render a text-xs utility class", () => {
		const { container } = render(<UserSkillsPage {...props()} />);
		expect(container.querySelector(".text-xs")).toBeNull();
	});

	it("keeps every table text at the base size", () => {
		render(<UserSkillsPage {...props()} />);
		for (const table of screen.getAllByRole("table")) {
			expect(table).toHaveClass("text-base");
			expect(table.querySelector(".text-sm, .text-xs")).toBeNull();
		}
	});

	it("fits the desktop skill table without a forced minimum width", () => {
		render(<UserSkillsPage {...props()} />);
		const table = screen.getAllByRole("table")[0];
		expect(table).toHaveClass("w-full");
		expect(table.className).not.toMatch(/min-w-/);
		expect(
			within(table).getAllByRole("button", { name: "申告する" })[0],
		).toBeVisible();
	});

	it("keeps requirement phrases together in desktop and mobile layouts", () => {
		const durationSkill = {
			...userSkillsSample[0],
			skillId: "skill-duration",
			nextRequirement: {
				kind: "reduceDurationToLimit" as const,
				currentMedianSeconds: 1500,
				limitSeconds: 1200,
			},
		};
		render(
			<UserSkillsPage
				{...props({ skills: [userSkillsSample[0], durationSkill] })}
			/>,
		);
		for (const phrase of [
			"録画しながらあと 1 回行う",
			"1回を 20 分以内で行う",
		]) {
			const matches = screen.getAllByText(phrase, { exact: true });
			expect(matches.length).toBe(2);
			for (const match of matches)
				expect(match).toHaveClass("whitespace-nowrap");
		}
	});

	it("does not repeat another person's name in the organization subtitle", () => {
		render(<UserSkillsPage {...props({ isViewer: false })} />);
		expect(
			screen.getByRole("heading", { name: "林 翔太 のスキル" }),
		).toBeTruthy();
		expect(screen.getByText("総務部", { selector: "p" })).toBeTruthy();
		expect(screen.queryByText("林 翔太 ・ 総務部")).toBeNull();
	});
});
