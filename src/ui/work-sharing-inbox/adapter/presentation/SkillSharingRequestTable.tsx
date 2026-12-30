import { Button } from "../../../../components/ui/button";
import { formatSkillDate } from "../../../skill/formatSkillDate";
import type { SkillSharingRequestValue } from "../../../skill/skillRequests";

export type SkillSharingRequestTableProperties = {
	requests: SkillSharingRequestValue[];
	onShareSkillRequest: (skillSharingRequestId: string) => void;
};

const headers = ["業務", "依頼元", "依頼日", "状態"];

export function SkillSharingRequestTable({
	requests,
	onShareSkillRequest,
}: SkillSharingRequestTableProperties) {
	return (
		<table className="w-full border border-neutral-300 text-left text-sm">
			<thead className="bg-neutral-100 text-neutral-600">
				<tr>
					{headers.map((header) => (
						<th className="px-4 py-3 font-normal" key={header} scope="col">
							{header}
						</th>
					))}
					<th className="px-4 py-3 font-normal" scope="col">
						<span className="sr-only">操作</span>
					</th>
				</tr>
			</thead>
			<tbody>
				{requests.map((request) => (
					<tr
						className="border-t border-neutral-200"
						key={request.skillSharingRequestId}
					>
						<td className="px-4 py-3 font-bold text-neutral-950">
							{request.skillName}
						</td>
						<td className="px-4 py-3">{request.requesterUserName}</td>
						<td className="px-4 py-3">
							{formatSkillDate(request.requestedAt)}
						</td>
						<td className="px-4 py-3">
							<span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-neutral-700">
								未回答
							</span>
						</td>
						<td className="px-4 py-3">
							<Button
								onClick={() =>
									onShareSkillRequest(request.skillSharingRequestId)
								}
								type="button"
							>
								共有する
							</Button>
						</td>
					</tr>
				))}
			</tbody>
		</table>
	);
}
