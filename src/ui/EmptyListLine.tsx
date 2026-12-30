import { createContext, type ReactNode, useContext } from "react";

const EmptyStateFlagContext = createContext(false);

export const useEmptyStateFlag = () => useContext(EmptyStateFlagContext);

export function EmptyStateFlagProvider({
	enabled,
	children,
}: {
	enabled: boolean;
	children: ReactNode;
}) {
	return (
		<EmptyStateFlagContext.Provider value={enabled}>
			{children}
		</EmptyStateFlagContext.Provider>
	);
}

export type EmptyListLineProperties = {
	objectName: string;
};

export function EmptyListLine({ objectName }: EmptyListLineProperties) {
	const enabled = useEmptyStateFlag();
	if (!enabled) return null;
	return (
		<p className="text-sm text-neutral-600">{`${objectName}はまだありません`}</p>
	);
}

export const withEmptyStateFlagOn = (Story: () => ReactNode) => (
	<EmptyStateFlagProvider enabled={true}>
		<Story />
	</EmptyStateFlagProvider>
);
