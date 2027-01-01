import { Button } from "../../../../components/ui/button";

export type SkillOrganizationsDialogProps = {
	organizations: { organizationId: string; organizationName: string }[];
	selectedOrganizationIds: string[];
	saveDisabled: boolean;
	onToggle: (organizationId: string, checked: boolean) => void;
	onClose: () => void;
	onSave: () => void;
};

export function SkillOrganizationsDialog({
	organizations,
	selectedOrganizationIds,
	saveDisabled,
	onToggle,
	onClose,
	onSave,
}: SkillOrganizationsDialogProps) {
	return (
		<div className="fixed inset-0 z-50 flex items-end justify-center bg-neutral-950/40 p-0 md:items-center md:p-6">
			<div
				role="dialog"
				aria-modal="true"
				className="flex w-full max-w-md flex-col gap-4 rounded-t-lg bg-white p-5 shadow-lg md:rounded-lg"
			>
				<h2 className="text-lg font-semibold">部署を変更</h2>
				<div className="flex flex-col gap-3 text-base">
					{organizations.map((organization) => (
						<label
							key={organization.organizationId}
							className="flex items-center gap-3"
						>
							<input
								type="checkbox"
								aria-label={organization.organizationName}
								checked={selectedOrganizationIds.includes(
									organization.organizationId,
								)}
								className="size-4 accent-action"
								onChange={(event) =>
									onToggle(organization.organizationId, event.target.checked)
								}
							/>
							<span>{organization.organizationName}</span>
						</label>
					))}
				</div>
				<div className="flex flex-wrap justify-end gap-2">
					<Button className="text-base" variant="outline" onClick={onClose}>
						キャンセル
					</Button>
					<Button
						className="text-base"
						disabled={saveDisabled}
						onClick={onSave}
					>
						保存する
					</Button>
				</div>
			</div>
		</div>
	);
}
