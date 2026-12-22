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

  it("offers a three-person room without pretending to support distance preferences", () => {
    const Landing = Route.options.component as ComponentType;
    render(<Landing />);
    const trio = screen.getByRole("button", { name: "ثلاثية" });
    fireEvent.click(trio);
    expect(trio).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "ابدأ الثلاثية" }));
    expect(screen.getByText("تبدأ المحادثة عند اكتمال ثلاثة أشخاص.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "القريب مني" })).not.toBeInTheDocument();
  });

  it("keeps the Council unavailable until the database advertises support", () => {
    const Landing = Route.options.component as ComponentType;
    render(<Landing />);
    expect(screen.getByRole("button", {name:"المجلس"})).toBeDisabled();
    expect(screen.getByRole("button", {name:"القروبات"})).toBeEnabled();
    expect(screen.queryByRole("group", {name:"اختر لون سولف"})).not.toBeInTheDocument();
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
