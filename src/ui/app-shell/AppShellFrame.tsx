import type { ReactNode } from "react";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";

type AppShellFrameProperties = {
	title: string;
	children: ReactNode;
	headerActions?: ReactNode;
	showAdministration?: boolean;
};

export function AppShellFrame({
	title,
	children,
	headerActions,
	showAdministration = false,
}: AppShellFrameProperties) {
	return (
		<div className="min-h-screen bg-neutral-50 text-neutral-950">
			<header className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 bg-white px-4 py-3 md:h-16 md:px-6">
				<div
					role="img"
					aria-label="動画から手順書"
					className="text-lg font-semibold before:content-[attr(data-product-name)]"
					data-product-name="動画から手順書"
				/>
				{headerActions !== undefined ? (
					<div className="flex items-center gap-3 text-sm">{headerActions}</div>
				) : null}
			</header>
			<div className="flex min-h-[calc(100vh-4rem)] flex-col md:flex-row">
				<aside className="w-full border-b border-neutral-200 bg-white p-4 md:w-64 md:shrink-0 md:border-b-0 md:border-r">
					<nav
						aria-label="メインメニュー"
						className="flex flex-wrap gap-1 md:block md:space-y-1"
					>
						{["依頼", "録画", "業務", "マニュアル"].map((entry) => (
							<Button
								key={entry}
								variant="ghost"
								className="justify-start md:w-full"
							>
								{entry}
							</Button>
						))}
					</nav>
					{showAdministration ? (
						<div className="mt-4 md:mt-8">
							<div className="mb-2 px-3 text-xs font-semibold uppercase tracking-wide text-neutral-500">
								管理
							</div>
							<nav
								aria-label="管理メニュー"
								className="flex flex-wrap gap-1 md:block md:space-y-1"
							>
								{["ユーザー", "組織", "役職", "ロール"].map((entry) => (
									<Button
										key={entry}
										variant="ghost"
										className="justify-start md:w-full"
									>
										{entry}
									</Button>
								))}
							</nav>
						</div>
					) : null}
				</aside>
				<main className="flex-1 min-w-0 p-4 md:p-8">
					<Card className="mx-auto max-w-5xl">
						<div className="border-b border-neutral-200 p-6">
							<h1 className="text-xl font-semibold md:text-2xl">{title}</h1>
						</div>
						<div className="p-6">{children}</div>
					</Card>
				</main>
			</div>
		</div>
	);
}
