import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import LandingPage from "@/app/page";
import TopBar from "@/components/design-system/TopBar";
import EntityBadge from "@/components/design-system/EntityBadge";

describe("Landing page", () => {
  it('renders the hero headline "Engineered to evolve."', () => {
    render(<LandingPage />);
    expect(
      screen.getByText("Engineered to evolve."),
    ).toBeInTheDocument();
  });

  it('renders the "Spine Ready" subheadline', () => {
    render(<LandingPage />);
    expect(
      screen.getByText(/Spine Ready/i),
    ).toBeInTheDocument();
  });

  it("renders the concierge welcome bubble", () => {
    render(<LandingPage />);
    expect(
      screen.getByText(/How can we help you find your Tata today/i),
    ).toBeInTheDocument();
  });

  it("renders the bottom utility rail with four icons", () => {
    render(<LandingPage />);
    const nav = screen.getByRole("navigation", { name: /utility navigation/i });
    expect(nav).toBeInTheDocument();
  });
});

describe("TopBar component", () => {
  it("renders official Tata Motors wordmark image", () => {
    render(<TopBar pageTitle="Sales Concierge" />);
    // The wordmark is now a Scene7 <img> with alt="Tata Motors"
    const img = screen.getByRole("img", { name: /tata motors/i });
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute(
      "src",
      expect.stringContaining("s7ap1.scene7.com"),
    );
  });

  it("renders the page title", () => {
    render(<TopBar pageTitle="Sales Concierge" />);
    expect(screen.getByText("Sales Concierge")).toBeInTheDocument();
  });

  it("renders the rightSlot when provided", () => {
    render(
      <TopBar
        pageTitle="Sales Concierge"
        rightSlot={<EntityBadge entity="PROSPECT" />}
      />,
    );
    expect(screen.getByText("PROSPECT")).toBeInTheDocument();
  });
});

describe("EntityBadge component", () => {
  it("renders TMPV badge", () => {
    render(<EntityBadge entity="TMPV" />);
    expect(screen.getByText("TMPV")).toBeInTheDocument();
  });

  it("renders TML badge", () => {
    render(<EntityBadge entity="TML" />);
    expect(screen.getByText("TML")).toBeInTheDocument();
  });

  it("renders JLR badge", () => {
    render(<EntityBadge entity="JLR" />);
    expect(screen.getByText("JLR")).toBeInTheDocument();
  });

  it("renders PROSPECT badge", () => {
    render(<EntityBadge entity="PROSPECT" />);
    expect(screen.getByText("PROSPECT")).toBeInTheDocument();
  });
});
