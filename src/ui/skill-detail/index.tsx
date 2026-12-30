import { useState } from "react";
import type { SkillLevel } from "../../domain/skill/SkillLevel";
import { SkillAssessmentDialog } from "../skill-map/adapter/presentation/SkillAssessmentDialog";
import {
	deleteSkillWork,
	postSkillAssessment,
	postSkillSharingRequest,
	SkillApiError,
} from "../skill-map/adapter/repository/skillApiClient";
import { SkillDetailPage } from "./adapter/presentation/SkillDetailPage";
import { useSkillDetail } from "./adapter/repository/useSkillDetail";

type ConfirmTarget = {
	userId: string;
	userName: string;
	candidateLevel: SkillLevel | null;
};

const errorMessageOf = (error: unknown): string =>
	error instanceof SkillApiError && error.status === 409
		? "未回答の依頼があります"
		: "保存できませんでした";

export function SkillDetailScreen({
	skillId,
	onBackToSkillMap,
}: {
	skillId: string;
	onBackToSkillMap: () => void;
}) {
	const state = useSkillDetail(skillId);
	const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget | null>(
		null,
	);
	const [confirmErrorMessage, setConfirmErrorMessage] = useState<string | null>(
		null,
	);
	const [submitting, setSubmitting] = useState(false);
	const [actionMessage, setActionMessage] = useState<string | null>(null);
	const [actionErrorMessage, setActionErrorMessage] = useState<string | null>(
		null,
	);

	if (state.data === null)
		return (
			<section className="flex flex-col gap-4">
				<h1 className="text-2xl font-semibold">スキル</h1>
				<p className="text-neutral-600">
					{state.error === null ? "読み込み中" : state.error.message}
				</p>
			</section>
		);
	const detail = state.data;

	const removeWork = async (workId: string) => {
		setActionMessage(null);
		setActionErrorMessage(null);
		try {
			await deleteSkillWork(fetch, skillId, workId);
			state.reload();
		} catch (error) {
			setActionErrorMessage(errorMessageOf(error));
		}
	};

	const requestSharing = async (userId: string) => {
		setActionMessage(null);
		setActionErrorMessage(null);
		try {
			await postSkillSharingRequest(fetch, skillId, userId);
			setActionMessage("依頼しました");
		} catch (error) {
			setActionErrorMessage(errorMessageOf(error));
		}
	};

	const submitConfirmation = async (
		skillLevel: SkillLevel,
		commentText: string,
	) => {
		if (confirmTarget === null) return;
		setSubmitting(true);
		setConfirmErrorMessage(null);
		try {
			await postSkillAssessment(fetch, skillId, {
				assessedUserId: confirmTarget.userId,
				assessmentKind: "supervisorConfirmation",
				skillLevel,
				commentText,
			});
			setConfirmTarget(null);
			setActionMessage("確認しました");
			state.reload();
		} catch {
			setConfirmErrorMessage("保存できませんでした");
		} finally {
			setSubmitting(false);
		}
	};

	return (
		<>
			<SkillDetailPage
				skillName={detail.skillName}
				independentPersonCount={detail.independentPersonCount}
				referenceDurationSeconds={detail.referenceDurationSeconds}
				durationLimitSeconds={detail.durationLimitSeconds}
				manual={detail.manual}
				works={detail.works}
				people={detail.people}
				hiddenPersonCount={detail.hiddenPersonCount}
				canManageProficiency={detail.canManageProficiency}
				assessmentHistory={detail.assessmentHistory}
				actionMessage={actionMessage}
				actionErrorMessage={actionErrorMessage}
				onBackToSkillMap={onBackToSkillMap}
				onRemoveWork={(workId) => void removeWork(workId)}
				onConfirmLevel={(userId) => {
					const person = detail.people.find((entry) => entry.userId === userId);
					if (person === undefined) return;
					setConfirmErrorMessage(null);
					setConfirmTarget({
						userId,
						userName: person.userName,
						candidateLevel: person.candidateLevel,
					});
				}}
				onRequestSharing={(userId) => void requestSharing(userId)}
			/>
			{confirmTarget !== null ? (
				<SkillAssessmentDialog
					key={confirmTarget.userId}
					open
					title="習熟度を確認"
					personName={confirmTarget.userName}
					skillName={detail.skillName}
					candidateLevel={confirmTarget.candidateLevel}
					submitLabel="確定"
					submitting={submitting}
					errorMessage={confirmErrorMessage}
					onSubmit={(skillLevel, commentText) =>
						void submitConfirmation(skillLevel, commentText)
					}
					onClose={() => setConfirmTarget(null)}
				/>
			) : null}
		</>
	);
}
