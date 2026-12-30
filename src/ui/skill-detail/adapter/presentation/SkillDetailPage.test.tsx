import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { samplePeople } from "../../../skill-map/adapter/presentation/skillMapSamples";
import { SkillDetailPage, type SkillDetailPageProps } from "./SkillDetailPage";

const props = (
	overrides: Partial<SkillDetailPageProps> = {},
): SkillDetailPageProps => ({
	skillName: "請求書の登録",
	independentPersonCount: 1,
	referenceDurationSeconds: 660,
	durationLimitSeconds: 1320,
	manual: {
		manualId: "manual-invoice",
		manualVersionNumber: 2,
		readPersonCount: 3,
	},
	works: [{ workId: "work-1", workName: "請求書の登録" }],
	people: samplePeople.map((person) => ({
		userId: person.userId,
		userName: person.userName,
		organizationId: person.organizationId,
		organizationName: person.organizationName,
		confirmed: null,
		selfReport: null,
		candidateLevel: null,
		occurrenceCount: 0,
		medianDurationSeconds: null,
		lastPerformedAt: null,
		manualReadAt: null,
		nextRequirement: { kind: "readCurrentManual" },
	})),
	hiddenPersonCount: 0,
	canManageProficiency: true,
	assessmentHistory: [],
	onBackToSkillMap: () => {},
	onRemoveWork: () => {},
	onConfirmLevel: () => {},
	onRequestSharing: () => {},
	...overrides,
});

describe("SkillDetailPage", () => {
	it("keeps the skill name as the page heading and shows the summary", () => {
		render(<SkillDetailPage {...props()} />);

		expect(
			screen.getByRole("heading", { level: 1, name: "請求書の登録" }),
		).toBeInTheDocument();
		expect(screen.getByText("あり（読了 3 名）")).toBeInTheDocument();
		expect(screen.getByText("11分")).toBeInTheDocument();
	});

	it("removes a linked work only when the viewer can manage proficiency", () => {
		const onRemoveWork = vi.fn();
		const { unmount } = render(
			<SkillDetailPage {...props({ onRemoveWork })} />,
		);
		fireEvent.click(screen.getByRole("button", { name: "外す" }));
		expect(onRemoveWork).toHaveBeenCalledWith("work-1");
		unmount();

		render(<SkillDetailPage {...props({ canManageProficiency: false })} />);
		expect(screen.queryByRole("button", { name: "外す" })).toBeNull();
	});

	it("requests sharing and confirms a level for the chosen person", () => {
		const onRequestSharing = vi.fn();
		const onConfirmLevel = vi.fn();
		render(
			<SkillDetailPage {...props({ onRequestSharing, onConfirmLevel })} />,
		);

		const row = screen.getByText("佐藤 結衣").closest("li");
		expect(row).not.toBeNull();
		fireEvent.click(
			within(row as HTMLElement).getByRole("button", { name: "共有を依頼" }),
		);
		fireEvent.click(
			within(row as HTMLElement).getByRole("button", { name: "習熟度を確認" }),
		);

		expect(onRequestSharing).toHaveBeenCalledWith("user-sato");
		expect(onConfirmLevel).toHaveBeenCalledWith("user-sato");
	});

	it("shows the empty states under the heading when nothing is recorded", () => {
		render(
			<SkillDetailPage {...props({ people: [], works: [], manual: null })} />,
		);

		expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
		expect(screen.getByText("社員がいません")).toBeInTheDocument();
		expect(screen.getByText("業務がありません")).toBeInTheDocument();
		expect(screen.getByText("履歴がありません")).toBeInTheDocument();
	});
});
