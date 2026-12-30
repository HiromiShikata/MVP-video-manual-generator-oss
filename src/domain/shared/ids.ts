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
