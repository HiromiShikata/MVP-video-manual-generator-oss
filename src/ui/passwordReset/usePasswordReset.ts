export const usePasswordReset = (input: { fetch?: typeof fetch } = {}) => {
	const fetcher = input.fetch ?? fetch;
	return {
		requestPasswordReset: async (
			loginEmail: string,
		): Promise<{ kind: "accepted" } | { kind: "error" }> => {
			const response = await fetcher("/api/password-reset-requests", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ loginEmail }),
			});
			return response.status === 202 ? { kind: "accepted" } : { kind: "error" };
		},
		confirmPasswordReset: async (
			token: string,
			newPassword: string,
		): Promise<{ kind: "reset" } | { kind: "error" }> => {
			const response = await fetcher("/api/password-resets", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ token, newPassword }),
			});
			return response.status === 200 ? { kind: "reset" } : { kind: "error" };
		},
	};
};
