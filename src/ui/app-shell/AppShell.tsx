import type { ReactNode } from "react";
import type { CurrentUser } from "../currentUser";
import {
	type RouteCode,
	adminRouteCodes,
	primaryRouteCodes,
	routeLabels,
	routePathOf,
} from "./routes";
export function AppShell({
	currentUser,
	activeRoute,
	onNavigate,
	recordingControlSlot,
	securityEnabled,
	children,
}: {
	currentUser: CurrentUser;
	activeRoute: RouteCode;
	onNavigate?: (code: RouteCode) => void;
	recordingControlSlot: ReactNode;
	securityEnabled?: boolean;
	children: ReactNode;
}) {
	const showAdmin =
		currentUser.roleKind === "superUser" ||
		currentUser.roleKind === "tenantAdministrator" ||
		currentUser.permissionCodes.includes("registerUser");
	const link = (code: RouteCode) => (
		<a
			key={code}
			href={routePathOf(code)}
			aria-current={code === activeRoute ? "page" : undefined}
			onClick={(event) => {
				if (
					event.button !== 0 ||
					event.metaKey ||
					event.ctrlKey ||
					event.shiftKey ||
					event.altKey
				) {
					return;
				}
				event.preventDefault();
				onNavigate?.(code);
			}}
			className="block whitespace-nowrap rounded-md px-3 py-2 text-sm hover:bg-neutral-100"
		>
			{routeLabels[code]}
		</a>
	);
	const securityLinks = securityEnabled
		? ([
				"account",
				...(currentUser.roleKind === "tenantAdministrator" ? ["settings"] : []),
			] as RouteCode[])
		: [];
	return (
		<div className="min-h-screen max-w-full bg-neutral-50 text-neutral-950">
			<header className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-b border-neutral-200 bg-white px-4 py-3 md:h-16 md:px-6">
				<div className="flex min-w-0 items-center gap-3 font-semibold">
					<span aria-hidden="true">▣</span>AIマニュアル自動作成
				</div>
				<div className="flex min-w-0 max-w-full flex-wrap items-center gap-3 text-sm md:gap-5">
					{recordingControlSlot}
					<span>{currentUser.tenantName}</span>
					<span className="flex items-center gap-2">
						<span className="flex h-8 w-8 items-center justify-center rounded-full bg-neutral-800 text-white">
							{currentUser.displayName.slice(0, 1)}
						</span>
						<span className="min-w-0">
							<strong className="block">{currentUser.displayName}</strong>
							<span className="block">
								{currentUser.organizationNames.map((name) => (
									<span key={name}>
										<span>{name}</span> 組織{" "}
									</span>
								))}
								{currentUser.positionNames.map((name) => (
									<span key={name}>
										<span>{name}</span> 役職{" "}
									</span>
								))}
							</span>
						</span>
					</span>
				</div>
			</header>
			<div className="flex min-h-[calc(100vh-4rem)] flex-col md:flex-row">
				<aside className="w-full border-b border-neutral-200 bg-white p-4 md:w-64 md:shrink-0 md:border-b-0 md:border-r">
					<nav
						aria-label="メインメニュー"
						className="flex flex-wrap gap-1 md:block md:space-y-1"
					>
						{primaryRouteCodes.map(link)}
					</nav>
					{showAdmin ? (
						<div className="mt-4 border-t border-neutral-200 pt-3 md:mt-8 md:pt-5">
							<h2 className="mb-2 px-3 text-xs font-semibold text-neutral-500">
								管理
							</h2>
							<nav
								aria-label="管理メニュー"
								className="flex flex-wrap gap-1 md:block md:space-y-1"
							>
								{adminRouteCodes.map(link)}
							</nav>
						</div>
					) : null}
					<nav
						aria-label="アカウントメニュー"
						className="mt-4 border-t border-neutral-200 pt-3 md:mt-8 md:pt-5"
					>
						{securityLinks.map(link)}
					</nav>
				</aside>
				<main className="flex-1 min-w-0 p-4 md:p-8">{children}</main>
			</div>
		</div>
	);
}
