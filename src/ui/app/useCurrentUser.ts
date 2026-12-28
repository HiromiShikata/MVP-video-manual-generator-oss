import { useEffect, useState } from "react";
import type { CurrentUser } from "../currentUser";

export const useCurrentUser = (initialUser: CurrentUser | null = null) => {
	const [user, setUser] = useState<CurrentUser | null>(initialUser);
	const [loaded, setLoaded] = useState(initialUser !== null);
	useEffect(() => {
		if (initialUser !== null) return;
		const loadCurrentUser = async () => {
			try {
				const response = await fetch("/api/me");
				if (response.ok) {
					const body = (await response.json()) as { user: CurrentUser };
					setUser(body.user);
				}
			} catch {
				setUser(null);
			} finally {
				setLoaded(true);
			}
		};
		void loadCurrentUser();
	}, [initialUser]);
	return { user, setUser, loaded };
};
