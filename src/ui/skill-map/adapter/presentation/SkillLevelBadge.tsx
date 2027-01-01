import type { SkillLevel } from "../../../../domain/skill/SkillLevel";
import { cn } from "../../../../lib/utils";
import { skillLevelNames } from "../../domain/skillLevelName";

const levelStyles: Record<SkillLevel, string> = {
	1: "bg-skill-level-1-bg text-skill-level-1-ink",
	2: "bg-skill-level-2-bg text-skill-level-2-ink",
	3: "bg-skill-level-3-bg text-skill-level-3-ink",
	4: "bg-skill-level-4-bg text-skill-level-4-ink",
};

export type SkillLevelBadgeKind = "confirmed" | "candidate";

export function SkillLevelBadge({
	level,
	kind = "confirmed",
	className,
}: {
	level: SkillLevel;
	kind?: SkillLevelBadgeKind;
	className?: string;
}) {
	const kindLabel = kind === "confirmed" ? "確認済み" : "確認前";
	return (
		<span
			data-skill-level-kind={kind}
			aria-label={`${kindLabel} ${skillLevelNames[level]}`}
			role="img"
			className={cn(
				"inline-flex min-h-8 items-center justify-center whitespace-nowrap rounded-md px-3 py-1 text-base font-semibold",
				kind === "confirmed"
					? levelStyles[level]
					: "border-2 border-neutral-400 bg-white text-neutral-900",
				className,
			)}
		>
			{skillLevelNames[level]}
		</span>
	);
}
