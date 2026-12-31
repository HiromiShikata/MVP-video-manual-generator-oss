import { useState } from "react";
import { apiFetch } from "../app/apiFetch";
import type { CurrentUser } from "../currentUser";

export const useLogin = (onLoggedIn: (user: CurrentUser) => void) => {
	const [invalid, setInvalid] = useState(false);
	const login = async (loginEmail: string, password: string) => {
		setInvalid(false);
		const response = await apiFetch("/api/sessions", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ loginEmail, password }),
		});
		if (!response.ok) {
			setInvalid(true);
			return;
		}
		const body = (await response.json()) as { user: CurrentUser };
		onLoggedIn(body.user);
	};
	return { invalid, login };
};
