import { useState } from "react";
import type { SkillLevel } from "../../domain/skill/SkillLevel";
import { apiFetch } from "../app/apiFetch";
import { userFacingErrorMessage } from "../app/userFacingErrorMessage";
import { LIST_LOAD_FAILED_MESSAGE } from "../listLoad";
import { SkillAssessmentDialog } from "../skill-map/adapter/presentation/SkillAssessmentDialog";
import {
	postSkillAssessment,
	SkillApiError,
} from "../skill-map/adapter/repository/skillApiClient";
import { UserSkillsPage } from "./adapter/presentation/UserSkillsPage";
import { useUserSkills } from "./adapter/repository/useUserSkills";

type SelfReportTarget = {
	skillId: string;
	skillName: string;
	candidateLevel: SkillLevel | null;
};

export function UserSkillsScreen({ userId }: { userId: string }) {
	const state = useUserSkills(userId);
	const [target, setTarget] = useState<SelfReportTarget | null>(null);
	const [submitting, setSubmitting] = useState(false);
	const [dialogErrorMessage, setDialogErrorMessage] = useState<string | null>(
		null,
	);
	const [actionMessage, setActionMessage] = useState<string | null>(null);

	if (state.data === null)
		return (
			<section className="flex flex-col gap-4">
				<h1 className="text-2xl font-semibold">自分のスキル</h1>
				<p className="text-neutral-600">
					{state.error === null
						? "読み込み中"
						: userFacingErrorMessage(state.error, LIST_LOAD_FAILED_MESSAGE)}
				</p>
			</section>
		);
	const data = state.data;

	const submitSelfReport = async (
		skillLevel: SkillLevel,
		commentText: string,
	) => {
		if (target === null) return;
		setSubmitting(true);
		setDialogErrorMessage(null);
		try {
			await postSkillAssessment(apiFetch, target.skillId, {
				assessedUserId: userId,
				assessmentKind: "selfReport",
				skillLevel,
				commentText,
			});
			setTarget(null);
			setActionMessage("申告しました");
			state.reload();
		} catch (error) {
			setDialogErrorMessage(
				error instanceof SkillApiError && error.status === 403
					? "申告できません"
					: "保存できませんでした",
			);
		} finally {
			setSubmitting(false);
		}
	};

	return (
		<>
			<UserSkillsPage
				userName={data.userName}
				organizationName={data.organizationName}
				isViewer={data.isViewer}
				skills={data.skills}
				assessmentHistory={data.assessmentHistory}
				actionMessage={actionMessage}
				onSelfReport={(skillId) => {
					const skill = data.skills.find((entry) => entry.skillId === skillId);
					if (skill === undefined) return;
					setActionMessage(null);
					setDialogErrorMessage(null);
					setTarget({
						skillId,
						skillName: skill.skillName,
						candidateLevel: skill.candidateLevel,
					});
				}}
			/>
			{target !== null ? (
				<SkillAssessmentDialog
					key={target.skillId}
					open
					title="申告する"
					personName={data.userName}
					organizationName={data.organizationName}
					skillName={target.skillName}
					candidateLevel={target.candidateLevel}
					summary={[]}
					submitLabel="申告する"
					submitting={submitting}
					errorMessage={dialogErrorMessage}
					onSubmit={(skillLevel, commentText) =>
						void submitSelfReport(skillLevel, commentText)
					}
					onClose={() => setTarget(null)}
				/>
			) : null}
		</>
	);
}
