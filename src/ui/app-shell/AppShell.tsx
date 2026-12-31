import type { LucideIcon } from "lucide-react";
import {
	Award,
	BookOpen,
	Building2,
	Inbox,
	ListChecks,
	Shield,
	User,
	Users,
	Video,
} from "lucide-react";
import type { ReactNode } from "react";
import { CURRENT_PRODUCT_NAME } from "../brand/brand";
import type { CurrentUser } from "../currentUser";
import {
	adminRouteCodes,
	primaryRouteCodes,
	type RouteCode,
	routeLabels,
	routePathOf,
} from "./routes";

const routeIcons: Record<RouteCode, LucideIcon> = {
	requests: Inbox,
	recordings: Video,
	works: ListChecks,
	manuals: BookOpen,
	users: Users,
	organizations: Building2,
	positions: Award,
	roles: Shield,
	skills: BookOpen,
	userSkills: User,
	settings: ListChecks,
};
export function AppShell({
	currentUser,
	activeRoute,
	activeDetailId = null,
	onNavigate,
	recordingControlSlot,
	productName = CURRENT_PRODUCT_NAME,
	skillMapEnabled = false,
	settingsEnabled = false,
	unhandledRequestCount = 0,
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
	unhandledRequestCount?: number;
	children: ReactNode;
}) {
	const showAdmin =
		currentUser.roleKind === "superUser" ||
		currentUser.roleKind === "tenantAdministrator" ||
		currentUser.permissionCodes.includes("registerUser");
	const link = (code: RouteCode, detailId: string | null = null) => {
		const Icon = routeIcons[code];
		return (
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
				className="flex items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-sm hover:bg-sidebar-hover aria-[current=page]:bg-sidebar-active aria-[current=page]:text-sidebar-active-ink"
			>
				<Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
				{routeLabels[code]}
				{code === "requests" && unhandledRequestCount > 0 ? (
					<span
						data-testid="unhandled-request-count"
						className="ml-auto rounded-full bg-sidebar-active px-2 text-xs font-semibold text-sidebar-active-ink"
					>
						{unhandledRequestCount}
					</span>
				) : null}
			</a>
		);
	};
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
								{[
									...currentUser.organizationNames.map(
										(name) => `organization:${name}`,
									),
									...currentUser.positionNames.map(
										(name) => `position:${name}`,
									),
								].map((entry, index) => (
									<span key={entry}>
										{index > 0 ? " " : null}
										{entry.slice(entry.indexOf(":") + 1)}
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
						className={
							skillMapEnabled
								? "flex flex-nowrap gap-1 overflow-x-auto md:block md:space-y-1"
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
