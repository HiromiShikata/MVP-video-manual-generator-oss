import type { ReactNode } from "react";
import { useEffect, useRef } from "react";
import { CURRENT_PRODUCT_NAME } from "../brand/brand";
import type { CurrentUser } from "../currentUser";
import {
	adminRouteCodes,
	primaryRouteCodes,
	type RouteCode,
	routeLabels,
	routePathOf,
} from "./routes";
export function AppShell({
	currentUser,
	activeRoute,
	activeDetailId = null,
	onNavigate,
	recordingControlSlot,
	productName = CURRENT_PRODUCT_NAME,
	skillMapEnabled = false,
	settingsEnabled = false,
	children,
}: {
	currentUser: CurrentUser;
	activeRoute: RouteCode;
	activeDetailId?: string | null;
	onNavigate?: (code: RouteCode, detailId?: string | null) => void;
	recordingControlSlot: ReactNode;
	productName?: string;
	skillMapEnabled?: boolean;
	settingsEnabled?: boolean;
	children: ReactNode;
}) {
	const mainMenuRef = useRef<HTMLElement | null>(null);
	const scrolledRouteRef = useRef<string | null>(null);
	useEffect(() => {
		const routeKey = `${activeRoute}:${activeDetailId}`;
		if (!skillMapEnabled || scrolledRouteRef.current === routeKey) return;
		scrolledRouteRef.current = routeKey;
		mainMenuRef.current
			?.querySelector<HTMLElement>('[aria-current="page"]')
			?.scrollIntoView?.({ block: "nearest", inline: "center" });
	});
	const showAdmin =
		currentUser.roleKind === "superUser" ||
		currentUser.roleKind === "tenantAdministrator" ||
		currentUser.permissionCodes.includes("registerUser");
	const link = (code: RouteCode, detailId: string | null = null) => (
		<a
			key={code}
			href={routePathOf(code, detailId)}
			aria-current={
				code === activeRoute &&
				(detailId === null || detailId === activeDetailId)
					? "page"
					: undefined
			}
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
				onNavigate?.(code, detailId);
			}}
			className="block whitespace-nowrap rounded-md px-3 py-2 text-sm hover:bg-sidebar-hover aria-[current=page]:bg-sidebar-active aria-[current=page]:text-sidebar-active-ink"
		>
			{routeLabels[code]}
		</a>
	);
	return (
		<div className="min-h-screen max-w-full bg-neutral-50 text-neutral-950">
			<header className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-b border-neutral-200 bg-white px-4 py-3 md:h-16 md:px-6">
				<div className="flex min-w-0 items-center gap-3 font-semibold">
					<span aria-hidden="true">▣</span>
					{productName}
				</div>
				<div className="flex min-w-0 max-w-full flex-wrap items-center gap-3 text-sm md:gap-5">
					{recordingControlSlot}
					{settingsEnabled ? (
						<a
							href={routePathOf("settings")}
							onClick={(event) => {
								if (
									event.button !== 0 ||
									event.metaKey ||
									event.ctrlKey ||
									event.shiftKey ||
									event.altKey
								)
									return;
								event.preventDefault();
								onNavigate?.("settings");
							}}
							className="rounded-md px-2 py-1 hover:bg-neutral-100"
						>
							設定
						</a>
					) : null}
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
										<span>{name}</span>
										{skillMapEnabled ? null : " 組織"}{" "}
									</span>
								))}
								{currentUser.positionNames.map((name) => (
									<span key={name}>
										<span>{name}</span>
										{skillMapEnabled ? null : " 役職"}{" "}
									</span>
								))}
							</span>
						</span>
					</span>
				</div>
			</header>
			<div className="flex min-h-[calc(100vh-4rem)] flex-col md:flex-row">
				<aside className="w-full border-b border-sidebar-line bg-sidebar p-4 text-sidebar-ink md:w-64 md:shrink-0 md:border-b-0 md:border-r md:border-sidebar-line">
					<nav
						aria-label="メインメニュー"
						ref={mainMenuRef}
						className={
							skillMapEnabled
								? "flex flex-nowrap gap-1 overflow-x-auto pr-8 [mask-image:linear-gradient(to_right,black_calc(100%-2rem),transparent)] md:block md:space-y-1 md:[mask-image:none] md:pr-0"
								: "flex flex-wrap gap-1 md:block md:space-y-1"
						}
					>
						{primaryRouteCodes.map((code) => link(code))}
						{skillMapEnabled ? link("skills") : null}
						{skillMapEnabled ? link("userSkills", currentUser.userId) : null}
					</nav>
					{showAdmin ? (
						<div className="mt-4 border-t border-sidebar-line pt-3 md:mt-8 md:pt-5">
							<h2 className="mb-2 px-3 text-xs font-semibold text-sidebar-muted">
								管理
							</h2>
							<nav
								aria-label="管理メニュー"
								className="flex flex-wrap gap-1 md:block md:space-y-1"
							>
								{adminRouteCodes.map((code) => link(code))}
							</nav>
						</div>
					) : null}
				</aside>
				<main className="flex-1 min-w-0 p-4 md:p-8">{children}</main>
			</div>
		</div>
	);
}
