import { useCallback, useEffect, useState } from "react";
import type { CurrentUser } from "../currentUser";
import { useEmptyStateFlag } from "../EmptyListLine";
import { LIST_LOAD_FAILED_MESSAGE, requireOkResponseWhen } from "../listLoad";
import type { TenantOption } from "../users/UsersPage";
import { type PositionRow, PositionsPage } from "./PositionsPage";
export function PositionsPageContainer({
	currentUser,
}: {
	currentUser: CurrentUser;
}) {
	const [positions, setPositions] = useState<PositionRow[]>([]);
	const [tenants, setTenants] = useState<TenantOption[] | undefined>();
	const [errorMessage, setErrorMessage] = useState<string>();
	const [loaded, setLoaded] = useState(false);
	const emptyStateEnabled = useEmptyStateFlag();
	const load = useCallback(async () => {
		const checkResponse = requireOkResponseWhen(emptyStateEnabled);
		try {
			const response = checkResponse(await fetch("/api/positions"));
			const body = (await response.json()) as {
				positions: Array<{
					positionId?: string;
					positionRank: number;
					positionName?: string;
				}>;
			};
			setPositions(
				body.positions
					.filter(
						(
							position,
						): position is {
							positionId: string;
							positionRank: number;
							positionName?: string;
						} => typeof position.positionId === "string",
					)
					.map((position) => ({
						positionId: position.positionId,
						positionRank: position.positionRank,
						positionName:
							position.positionName ?? String(position.positionRank),
					})),
			);
			if (currentUser.roleKind === "superUser") {
				const tenantResponse = checkResponse(await fetch("/api/tenants"));
				setTenants(
					((await tenantResponse.json()) as { tenants: TenantOption[] })
						.tenants,
				);
			}
			setLoaded(true);
		} catch (error) {
			if (!emptyStateEnabled) throw error;
			setErrorMessage(LIST_LOAD_FAILED_MESSAGE);
		}
	}, [currentUser.roleKind, emptyStateEnabled]);
	useEffect(() => {
		void load();
	}, [load]);
	return (
		<PositionsPage
			positions={positions}
			loaded={loaded}
			onCreatePosition={async (input) => {
				const response = await fetch("/api/positions", {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify(input),
				});
				if (!response.ok) {
					const body = (await response.json()) as { message?: string };
					setErrorMessage(
						body.message ??
							"作成できませんでした。入力内容を確認してください。",
					);
					return;
				}
				setErrorMessage(undefined);
				await load();
			}}
			tenants={tenants}
			errorMessage={errorMessage}
		/>
	);
}
