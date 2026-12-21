import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "@/routes/index";
import type { ComponentType } from "react";

describe("Duo landing preferences", () => {
  beforeEach(() => {
    window.localStorage.removeItem("duo_wave");
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.removeItem("duo_wave");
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
    const trigger = screen.getByRole("button", { name: "لون سولف" });
    fireEvent.click(trigger);
    const blue = screen.getByRole("button", { name: "أزرق", exact: true });
    const purple = screen.getByRole("button", { name: "بنفسجي" });
    fireEvent.click(blue);
    expect(blue).toHaveAttribute("aria-pressed", "true");
    expect(purple).toHaveAttribute("aria-pressed", "false");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(container.querySelector(".duo-app")).toHaveAttribute("data-wave", "blue");
  });
});
