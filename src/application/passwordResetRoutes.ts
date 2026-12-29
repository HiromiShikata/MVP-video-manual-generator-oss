import type { PasswordResetConfirmResult } from "../usecase/passwordReset/PasswordResetConfirmUseCase";
export type PasswordResetRouteDependencies = {
	passwordResetEnabled: boolean;
	requestPasswordReset: (input: { loginEmail: string }) => Promise<void>;
	confirmPasswordReset: (input: {
		token: string;
		newPassword: string;
	}) => Promise<PasswordResetConfirmResult>;
};
const json = (body: unknown, status: number): Response =>
	Response.json(body, { status });
const bodyOf = async (
	request: Request,
): Promise<Record<string, unknown> | null> => {
	try {
		const body: unknown = await request.json();
		return typeof body === "object" && body !== null && !Array.isArray(body)
			? (body as Record<string, unknown>)
			: null;
	} catch {
		return null;
	}
};
export const handlePasswordResetRequestRoute = async (
	request: Request,
	deps: PasswordResetRouteDependencies,
): Promise<Response> => {
	if (!deps.passwordResetEnabled) return json({ error: "not-found" }, 404);
	const body = await bodyOf(request);
	if (body === null || typeof body.loginEmail !== "string")
		return json({ error: "invalid-request" }, 400);
	await deps.requestPasswordReset({ loginEmail: body.loginEmail });
	return json({ status: "accepted" }, 202);
};
export const handlePasswordResetConfirmRoute = async (
	request: Request,
	deps: PasswordResetRouteDependencies,
): Promise<Response> => {
	if (!deps.passwordResetEnabled) return json({ error: "not-found" }, 404);
	const body = await bodyOf(request);
	if (
		body === null ||
		typeof body.token !== "string" ||
		typeof body.newPassword !== "string"
	)
		return json({ error: "invalid-request" }, 400);
	const result = await deps.confirmPasswordReset({
		token: body.token,
		newPassword: body.newPassword,
	});
	if (result.kind === "reset") return json({ status: "reset" }, 200);
	return json({ error: result.kind }, 400);
};
