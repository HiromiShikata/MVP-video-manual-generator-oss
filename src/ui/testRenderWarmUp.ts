import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";

const warmUpLabel = "warm-up label";
const warmUpValue = "warm-up value";

render(
	createElement(
		"form",
		null,
		createElement(
			"label",
			null,
			warmUpLabel,
			createElement("input", { type: "text", onChange: () => undefined }),
		),
		createElement("button", { type: "button" }, warmUpLabel),
	),
);
screen.getByRole("button", { name: warmUpLabel });
fireEvent.change(screen.getByLabelText(warmUpLabel), {
	target: { value: warmUpValue },
});
cleanup();
