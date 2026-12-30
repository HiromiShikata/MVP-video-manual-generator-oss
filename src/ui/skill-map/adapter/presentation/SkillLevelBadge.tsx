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
	showName = false,
}: {
	level: SkillLevel;
	kind?: SkillLevelBadgeKind;
	showName?: boolean;
}) {
	const kindLabel = kind === "confirmed" ? "確認済み" : "候補";
	return (
		<span
			role="img"
			data-skill-level-kind={kind}
			aria-label={`${kindLabel} ${level} ${skillLevelNames[level]}`}
			className="inline-flex items-center gap-2 text-sm"
		>
			<span
				className={cn(
					"inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2 font-semibold",
					kind === "confirmed"
						? levelStyles[level]
						: "border-2 border-dashed border-skill-candidate bg-white text-skill-level-1-ink",
				)}
			>
				{level}
			</span>
			{showName ? (
				<span className="whitespace-nowrap">
					{skillLevelNames[level]}
					{kind === "candidate" ? "（候補）" : ""}
				</span>
			) : null}
		</span>
	);
}
