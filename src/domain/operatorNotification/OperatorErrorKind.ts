export const OPERATOR_ERROR_KINDS = [
	"password-reset-mail",
	"manual-generation",
	"manual-video-edit-instruction",
	"manual-edited-video-save",
	"work-sharing-ai-reply",
	"work-sharing-session-update",
	"daily-work-analysis",
	"work-analysis-create",
] as const;
export type OperatorErrorKind = (typeof OPERATOR_ERROR_KINDS)[number];
export const operatorErrorKindLabels: Record<OperatorErrorKind, string> = {
	"password-reset-mail": "パスワード再設定メール",
	"manual-generation": "マニュアル生成",
	"manual-video-edit-instruction": "動画編集指示",
	"manual-edited-video-save": "編集済み動画保存",
	"work-sharing-ai-reply": "業務共有AI返信",
	"work-sharing-session-update": "業務共有セッション更新",
	"daily-work-analysis": "日次業務分析",
	"work-analysis-create": "業務分析作成",
};
