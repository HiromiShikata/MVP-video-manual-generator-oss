export type RecordingId = string & { readonly __brand: "RecordingId" };
export type UserId = string & { readonly __brand: "UserId" };
export type TenantId = string & { readonly __brand: "TenantId" };
export type RoleId = string;
export type OrganizationId = string;
export type PositionId = string;
export type ManualId = string & { readonly __brand: "ManualId" };
export type SkillId = string & { readonly __brand: "SkillId" };
export type SkillAssessmentId = string & {
	readonly __brand: "SkillAssessmentId";
};
export type SkillSharingRequestId = string & {
	readonly __brand: "SkillSharingRequestId";
};
export type ManualQuestionId = string & {
	readonly __brand: "ManualQuestionId";
};
export type WorkNoteId = string & { readonly __brand: "WorkNoteId" };
export type ManualDraftId = string & { readonly __brand: "ManualDraftId" };
export type ManualUsageId = string & { readonly __brand: "ManualUsageId" };
export type InquiryId = string & { readonly __brand: "InquiryId" };
export type InquiryReplyDraftId = string & {
	readonly __brand: "InquiryReplyDraftId";
};

const parseBrandedId = <Brand extends string>(
	value: string,
): string & { readonly __brand: Brand } =>
	value as string & { readonly __brand: Brand };

const parseId = <Brand extends string>(
	value: string,
): (string & { readonly __brand: Brand }) | null =>
	value.trim() === "" ? null : parseBrandedId<Brand>(value);

export const parseUserId = (value: string): UserId | null =>
	parseId<"UserId">(value);
export const parseTenantId = (value: string): TenantId | null =>
	parseId<"TenantId">(value);
export const parseManualId = (value: string): ManualId | null =>
	parseId<"ManualId">(value);
export const parseSkillId = (value: string): SkillId | null =>
	parseId<"SkillId">(value);
export const parseSkillAssessmentId = (
	value: string,
): SkillAssessmentId | null => parseId<"SkillAssessmentId">(value);
export const parseSkillSharingRequestId = (
	value: string,
): SkillSharingRequestId | null => parseId<"SkillSharingRequestId">(value);
export const parseManualQuestionId = (value: string): ManualQuestionId | null =>
	parseId<"ManualQuestionId">(value);
