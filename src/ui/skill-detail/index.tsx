import { useState } from "react";
import { Button } from "../../components/ui/button";
import type { SkillLevel } from "../../domain/skill/SkillLevel";
import { apiFetch } from "../app/apiFetch";
import { userFacingErrorMessage } from "../app/userFacingErrorMessage";
import { LIST_LOAD_FAILED_MESSAGE } from "../listLoad";
import { SkillAssessmentDialog } from "../skill-map/adapter/presentation/SkillAssessmentDialog";
import { SkillSharingRequestDialog } from "../skill-map/adapter/presentation/SkillSharingRequestDialog";
import {
	deleteSkillWork,
	postSkillAssessment,
	postSkillSharingRequest,
	SkillApiError,
	skillListPath,
	updateSkillOrganizations,
} from "../skill-map/adapter/repository/skillApiClient";
import { useSkillJsonResource } from "../skill-map/adapter/repository/useSkillJsonResource";
import { formatDateOnly } from "../skill-map/domain/formatSkillValues";
import type { SkillMapResponse } from "../skill-map/domain/skillMapPayload";
import { SkillDetailPage } from "./adapter/presentation/SkillDetailPage";
import { useSkillDetail } from "./adapter/repository/useSkillDetail";

type ConfirmTarget = {
	userId: string;
	userName: string;
	organizationName: string;
	candidateLevel: SkillLevel | null;
	occurrenceCount: number;
	medianDurationSeconds: number | null;
	lastPerformedAt: string | null;
	manualReadAt: string | null;
	questionCount: number;
};

const minutesTextOf = (seconds: number | null): string =>
	seconds === null ? "-" : `${Math.round(seconds / 60)} 分`;

const confirmSummaryOf = (
	target: ConfirmTarget,
	referenceDurationSeconds: number | null,
) => [
	{ label: "行った回数", value: `${target.occurrenceCount} 回` },
	{
		label: "1回の時間",
		value: minutesTextOf(target.medianDurationSeconds),
	},
	{
		label: "慣れた人の時間",
		value: minutesTextOf(referenceDurationSeconds),
	},
	{ label: "最後に行った日", value: formatDateOnly(target.lastPerformedAt) },
	{ label: "マニュアルを読んだ日", value: formatDateOnly(target.manualReadAt) },
	{ label: "質問", value: `${target.questionCount} 件` },
];

const errorMessageOf = (error: unknown): string =>
	error instanceof SkillApiError && error.status === 409
		? "未回答の依頼があります"
		: "保存できませんでした";

export function SkillDetailScreen({ skillId }: { skillId: string }) {
	const state = useSkillDetail(skillId);
	const organizationsState = useSkillJsonResource<SkillMapResponse>(
		skillListPath(null),
	);
	const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget | null>(
		null,
	);
	const [confirmErrorMessage, setConfirmErrorMessage] = useState<string | null>(
		null,
	);
	const [sharingDialogOpen, setSharingDialogOpen] = useState(false);
	const [organizationDialogOpen, setOrganizationDialogOpen] = useState(false);
	const [organizationIds, setOrganizationIds] = useState<string[]>([]);
	const [organizationSelectionTouched, setOrganizationSelectionTouched] =
		useState(false);
	const [sharingErrorMessage, setSharingErrorMessage] = useState<string | null>(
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
					{state.error === null
						? "読み込み中"
						: userFacingErrorMessage(state.error, LIST_LOAD_FAILED_MESSAGE)}
				</p>
			</section>
		);
	const detail = state.data;
	const visibleOrganizations =
		organizationsState.data?.organizations ?? detail.organizations ?? [];

	const removeWork = async (workId: string) => {
		setActionMessage(null);
		setActionErrorMessage(null);
		try {
			await deleteSkillWork(apiFetch, skillId, workId);
			state.reload();
		} catch (error) {
			setActionErrorMessage(errorMessageOf(error));
		}
	};

	const requestSharing = async (recipientUserId: string) => {
		setSubmitting(true);
		setSharingErrorMessage(null);
		try {
			await postSkillSharingRequest(apiFetch, skillId, recipientUserId);
			setSharingDialogOpen(false);
			setActionMessage("依頼しました");
		} catch (error) {
			setSharingErrorMessage(errorMessageOf(error));
		} finally {
			setSubmitting(false);
		}
	};
	const updateOrganizations = async () => {
		if (organizationIds.length === 0) return;
		try {
			await updateSkillOrganizations(apiFetch, skillId, organizationIds);
			setOrganizationDialogOpen(false);
			setActionMessage("変更しました");
			state.reload();
		} catch (error) {
			setActionErrorMessage(
				error instanceof SkillApiError
					? String(error.status)
					: "保存できませんでした",
			);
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
			await postSkillAssessment(apiFetch, skillId, {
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
				organizations={detail.organizations ?? []}
				selectedOrganizationIds={(detail.organizations ?? []).map(
					(organization) => organization.organizationId,
				)}
				manual={detail.manual}
				works={detail.works}
				people={detail.people}
				canManageProficiency={detail.canManageProficiency}
				actionMessage={actionMessage}
				actionErrorMessage={actionErrorMessage}
				onRemoveWork={(workId) => void removeWork(workId)}
				onConfirmLevel={(userId) => {
					const person = detail.people.find((entry) => entry.userId === userId);
					if (person === undefined) return;
					setConfirmErrorMessage(null);
					setConfirmTarget({
						userId,
						userName: person.userName,
						organizationName: person.organizationName,
						candidateLevel: person.candidateLevel,
						occurrenceCount: person.occurrenceCount,
						medianDurationSeconds: person.medianDurationSeconds,
						lastPerformedAt: person.lastPerformedAt,
						manualReadAt: person.manualReadAt,
						questionCount: person.questionCount,
					});
				}}
				onOpenSharingRequest={() => {
					setSharingErrorMessage(null);
					setSharingDialogOpen(true);
				}}
				onOpenOrganizationDialog={() => {
					setOrganizationIds(
						visibleOrganizations.length > (detail.organizations ?? []).length
							? (detail.organizations ?? []).map(
									(organization) => organization.organizationId,
								)
							: [],
					);
					setOrganizationSelectionTouched(false);
					setOrganizationDialogOpen(true);
				}}
			/>
			{organizationDialogOpen ? (
				<div
					role="dialog"
					className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/40 p-6"
				>
					<div className="flex w-full max-w-md flex-col gap-4 rounded-lg bg-white p-5">
						<h2>部署を変更</h2>
						{visibleOrganizations.map((organization) => (
							<label key={organization.organizationId} className="flex gap-2">
								<input
									type="checkbox"
									aria-label={organization.organizationName}
									checked={organizationIds.includes(
										organization.organizationId,
									)}
									onChange={(event) => {
										setOrganizationSelectionTouched(true);
										setOrganizationIds((current) =>
											event.target.checked
												? [...current, organization.organizationId]
												: current.filter(
														(id) => id !== organization.organizationId,
													),
										);
									}}
								/>
								{organization.organizationName}
							</label>
						))}
						<div className="flex justify-end gap-2">
							<Button
								variant="outline"
								onClick={() => setOrganizationDialogOpen(false)}
							>
								キャンセル
							</Button>
							<Button
								disabled={
									organizationIds.length === 0 || !organizationSelectionTouched
								}
								onClick={() => void updateOrganizations()}
							>
								保存する
							</Button>
						</div>
					</div>
				</div>
			) : null}
			{sharingDialogOpen ? (
				<SkillSharingRequestDialog
					skillName={detail.skillName}
					people={detail.people.map((person) => ({
						userId: person.userId,
						userName: person.userName,
						organizationName: person.organizationName,
					}))}
					submitting={submitting}
					errorMessage={sharingErrorMessage}
					onSubmit={(recipientUserId) => void requestSharing(recipientUserId)}
					onClose={() => setSharingDialogOpen(false)}
				/>
			) : null}
			{confirmTarget !== null ? (
				<SkillAssessmentDialog
					key={confirmTarget.userId}
					open
					title="習熟度を確認"
					personName={confirmTarget.userName}
					organizationName={confirmTarget.organizationName}
					skillName={detail.skillName}
					candidateLevel={confirmTarget.candidateLevel}
					summary={confirmSummaryOf(
						confirmTarget,
						detail.referenceDurationSeconds,
					)}
					submitLabel="確認する"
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
