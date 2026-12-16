import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "@/routes/index";
import type { ComponentType } from "react";

describe("Duo landing preferences", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
  });

  it("does not offer city sharing on the landing screen", () => {
    const Landing = Route.options.component as ComponentType;
    render(<Landing />);
    expect(screen.queryByRole("switch", { name: "إظهار مدينتي" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ابدأ الدردشة" })).toBeEnabled();
  });

  it("changes the ambient wave from the header selector", () => {
    const Landing = Route.options.component as ComponentType;
    const { container } = render(<Landing />);
    const blue = screen.getByRole("button", { name: "أزرق ليلي" });
    fireEvent.click(blue); // spreads the colour stack
    fireEvent.click(blue); // picks the colour
    expect(blue).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "بنفسجي" })).toHaveAttribute("aria-pressed", "false");
    expect(container.querySelector(".duo-app")).toHaveAttribute("data-wave", "blue");
  });
});
