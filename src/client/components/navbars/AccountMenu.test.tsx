import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import type { UserProfile } from "../../hooks/user/useUserProfile";
import { COMMANDS } from "../search/commands";
import AccountMenu, { ACCOUNT_PAGES } from "./AccountMenu";

// Without the inlined styles, which name every state class.
const render = (path: string, profile?: UserProfile) =>
  renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <AccountMenu profile={profile} isMobile={false} onNavigate={() => undefined} />
    </MemoryRouter>,
  ).replace(/<style[\s\S]*?<\/style>/g, "");

describe("AccountMenu", () => {
  it("shows the name and gem balance, and says it opens a menu", () => {
    const html = render("/internal", { _id: "u1", username: "sam", gems: 1250 } as UserProfile);
    expect(html).toContain("sam");
    expect(html).toContain(`${(1250).toLocaleString()} gems`);
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).not.toContain("Mui-selected");
  });

  it("renders without a balance while the profile is loading", () => {
    expect(render("/internal")).not.toContain("gems");
  });

  it("is highlighted on each of its pages, since they have no row of their own", () => {
    for (const page of ACCOUNT_PAGES) expect(render(page.path), page.label).toContain("Mui-selected");
    expect(render("/internal/settings/notifications")).toContain("Mui-selected");
  });

  it("only holds pages the search palette can also open", () => {
    const labels = COMMANDS.map((c) => c.label);
    for (const page of ACCOUNT_PAGES) expect(labels).toContain(page.label);
  });
});
