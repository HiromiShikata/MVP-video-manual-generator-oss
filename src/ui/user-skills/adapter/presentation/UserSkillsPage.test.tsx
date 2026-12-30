import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { UserSkillsPage } from "./UserSkillsPage";

const skill = {
	skillId: "skill-invoice",
	skillName: "請求書の登録",
	manual: null,
	confirmed: null,
	selfReport: null,
	candidateLevel: 2 as const,
	occurrenceCount: 2,
	medianDurationSeconds: null,
	lastPerformedAt: null,
	manualReadAt: null,
	nextRequirement: {
		kind: "recordOccurrences" as const,
		remainingOccurrenceCount: 1,
	},
};

describe("UserSkillsPage", () => {
	it("shows the next requirement and the candidate for the viewer's own skill", () => {
		render(
			<UserSkillsPage
				userName="林 翔太"
				organizationName="総務部"
				isViewer
				skills={[skill]}
				onSelfReport={() => {}}
			/>,
		);

		expect(
			screen.getByRole("heading", { level: 1, name: "自分のスキル" }),
		).toBeInTheDocument();
		expect(
			screen.getByLabelText("候補 2 支援を受けて実施"),
		).toBeInTheDocument();
		expect(screen.getByText("次の段階: あと 1 回の実施")).toBeInTheDocument();
	});

	it("opens the self-report for a skill when the viewer presses 申告する", () => {
		const onSelfReport = vi.fn();
		render(
			<UserSkillsPage
				userName="林 翔太"
				organizationName="総務部"
				isViewer
				skills={[skill]}
				onSelfReport={onSelfReport}
			/>,
		);

		fireEvent.click(screen.getByRole("button", { name: "申告する" }));
		expect(onSelfReport).toHaveBeenCalledWith("skill-invoice");
	});

	it("hides the self-report button when the page shows someone else's skills", () => {
		render(
			<UserSkillsPage
				userName="林 翔太"
				organizationName="総務部"
				isViewer={false}
				skills={[skill]}
				onSelfReport={() => {}}
			/>,
		);

		expect(screen.queryByRole("button", { name: "申告する" })).toBeNull();
		expect(
			screen.getByRole("heading", { level: 1, name: "林 翔太 のスキル" }),
		).toBeInTheDocument();
	});

	it("keeps the heading and shows the empty state with no skill", () => {
		render(
			<UserSkillsPage
				userName="林 翔太"
				organizationName="総務部"
				isViewer
				skills={[]}
				onSelfReport={() => {}}
			/>,
		);

		expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
		expect(screen.getByText("スキルがありません")).toBeInTheDocument();
	});
});
