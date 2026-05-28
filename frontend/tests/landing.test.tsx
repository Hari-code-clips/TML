/**
 * Landing / Explore page tests.
 *
 * Tests for:
 *   - TopBar component (dark command-center redesign)
 *   - EntityBadge component
 *   - TabNav component
 */

import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi, beforeAll } from "vitest";
import TopBar from "@/components/design-system/TopBar";
import EntityBadge from "@/components/design-system/EntityBadge";

// Mock Next.js navigation
vi.mock("next/navigation", () => ({
  usePathname: () => "/explore",
  useRouter: () => ({ replace: vi.fn() }),
}));

// Mock Next.js Image
vi.mock("next/image", () => ({
  default: ({ alt, ...props }: React.ImgHTMLAttributes<HTMLImageElement> & { alt: string }) => {
    // eslint-disable-next-line jsx-a11y/alt-text
    return <img alt={alt} {...props} />;
  },
}));

// Mock Next.js Link
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

describe("TopBar component", () => {
  it("renders official Tata Motors wordmark image", () => {
    render(<TopBar />);
    const img = screen.getByRole("img", { name: /tata motors/i });
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute(
      "src",
      expect.stringContaining("s7ap1.scene7.com"),
    );
  });

  // Updated: TopBar no longer renders pageTitle inline — it shows the wordmark only.
  // The pageTitle prop is deprecated; test that TopBar renders without errors.
  it("renders the TopBar header element", () => {
    render(<TopBar pageTitle="Sales Concierge" />);
    const header = screen.getByTestId("top-bar");
    expect(header).toBeInTheDocument();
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

  // evTheme is deprecated — whole app is dark. TopBar renders same wordmark always.
  it("renders the wordmark regardless of evTheme prop", () => {
    render(<TopBar pageTitle="Sales Concierge" evTheme />);
    const img = screen.getByRole("img", { name: /tata motors/i });
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute(
      "src",
      expect.stringContaining("scene7"),
    );
  });

  // showTabs is deprecated — TabNav is no longer inside TopBar.
  it("renders the TopBar without crashing when showTabs=true", () => {
    render(<TopBar pageTitle="Sales Concierge" showTabs />);
    const header = screen.getByTestId("top-bar");
    expect(header).toBeInTheDocument();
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

describe("TabNav component", () => {
  it("renders all 6 lifecycle tabs", async () => {
    const { default: TabNav } = await import("@/components/design-system/TabNav");
    render(<TabNav />);

    expect(screen.getByText("Explore")).toBeInTheDocument();
    expect(screen.getByText("Configure & Quote")).toBeInTheDocument();
    expect(screen.getByText("Test Drive")).toBeInTheDocument();
    expect(screen.getByText("My Vehicle")).toBeInTheDocument();
    expect(screen.getByText("Service")).toBeInTheDocument();
    expect(screen.getByText("Admin")).toBeInTheDocument();
  });

  it("marks explore as active when on /explore path", async () => {
    const { default: TabNav } = await import("@/components/design-system/TabNav");
    render(<TabNav />);

    const exploreLink = screen.getByRole("link", { name: /^Explore/i });
    expect(exploreLink).toHaveAttribute("aria-current", "page");
  });

  it("shows lock icon on gated tabs when not owner", async () => {
    const { default: TabNav } = await import("@/components/design-system/TabNav");
    render(<TabNav isOwner={false} />);

    // My Vehicle and Service should have aria-label with "sign in"
    const myVehicleLink = screen.getByRole("link", { name: /my vehicle.*sign in/i });
    expect(myVehicleLink).toBeInTheDocument();
  });

  it("does not show lock icon when isOwner=true", async () => {
    const { default: TabNav } = await import("@/components/design-system/TabNav");
    render(<TabNav isOwner={true} />);

    // No "sign in" aria-label on My Vehicle
    const links = screen.getAllByRole("link");
    const myVehicleLink = links.find((l) => l.getAttribute("aria-label")?.includes("My Vehicle"));
    expect(myVehicleLink?.getAttribute("aria-label")).not.toMatch(/sign in/i);
  });
});
