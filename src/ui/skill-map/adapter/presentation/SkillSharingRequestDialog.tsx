import { useId, useState } from "react";
import { Button } from "../../../../components/ui/button";
import { cn } from "../../../../lib/utils";

export type SharingRequestPerson = {
	userId: string;
	userName: string;
	organizationName: string;
};

export type SkillSharingRequestDialogProps = {
	skillName: string;
	people: SharingRequestPerson[];
	submitting?: boolean;
	errorMessage?: string | null;
	onSubmit: (recipientUserId: string) => void;
	onClose: () => void;
};

export function SkillSharingRequestDialog({
	skillName,
	people,
	submitting = false,
	errorMessage = null,
	onSubmit,
	onClose,
}: SkillSharingRequestDialogProps) {
	const titleId = useId();
	const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
	return (
		<div className="fixed inset-0 z-50 flex items-end justify-center bg-neutral-950/40 p-0 md:items-center md:p-6">
			<div
				role="dialog"
				aria-modal="true"
				aria-labelledby={titleId}
				className="flex max-h-full w-full flex-col gap-4 overflow-y-auto rounded-t-lg bg-white p-5 shadow-lg md:max-w-lg md:rounded-lg"
			>
				<div className="flex items-start justify-between gap-3">
					<div className="min-w-0">
						<h2 id={titleId} className="text-lg font-semibold">
							共有を依頼
						</h2>
						<p className="break-words text-sm text-neutral-600">{skillName}</p>
					</div>
					<Button
						variant="ghost"
						size="sm"
						className="text-sm"
						onClick={onClose}
					>
						閉じる
					</Button>
				</div>
				{people.length === 0 ? (
					<p className="text-neutral-600">社員がいません</p>
				) : (
					<ul className="flex flex-col divide-y divide-neutral-200 rounded-md border border-neutral-200">
						{people.map((person) => {
							const selected = person.userId === selectedUserId;
							return (
								<li key={person.userId}>
									<button
										type="button"
										aria-pressed={selected}
										onClick={() => setSelectedUserId(person.userId)}
										className={cn(
											"flex w-full items-center justify-between gap-3 px-4 py-3 text-left",
											selected ? "bg-neutral-100" : "hover:bg-neutral-50",
										)}
									>
										<span className="min-w-0 break-words font-semibold">
											{person.userName}
										</span>
										<span className="text-sm text-neutral-600">
											{person.organizationName}
										</span>
									</button>
								</li>
							);
						})}
					</ul>
				)}
				{errorMessage !== null ? (
					<p role="alert" className="text-sm text-error">
						{errorMessage}
					</p>
				) : null}
				<div className="flex justify-end gap-2">
					<Button
						disabled={selectedUserId === null || submitting}
						onClick={() => {
							if (selectedUserId !== null) onSubmit(selectedUserId);
						}}
					>
						依頼する
					</Button>
				</div>
			</div>
		</div>
	);
}
