import { useEffect, useMemo } from "react";
import type { ReactNode } from "react";
import { ThemeProvider } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";
// Roboto, self-hosted (FONT_SANS in ./index). Each subset is its own file behind a unicode-range, so a browser
// downloads only the alphabets a page uses.
import "@fontsource-variable/roboto/wght.css";
import "@fontsource-variable/roboto/wght-italic.css";
import useMediaQuery from "@mui/material/useMediaQuery";
import { createAppTheme } from "./index";
import type { ThemeMode } from "./index";
import { useUserProfile } from "../hooks/user/useUserProfile";

/**
 * Read before the profile query resolves, so the first paint is already the right theme
 * instead of flashing dark at someone who chose light. Kept in sync on every save.
 */
const STORAGE_KEY = "xendelta:theme";

function readCachedPreference(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    // Private mode, or site data blocked. Fall back to the OS setting.
    return "";
  }
}

export default function AppThemeProvider({ children }: { children: ReactNode }) {
  const { profile } = useUserProfile();
  const prefersDark = useMediaQuery("(prefers-color-scheme: dark)");

  // The profile is the source of truth once it lands; until then the cached copy stands in.
  const preference = profile?.theme ?? readCachedPreference();

  useEffect(() => {
    if (profile?.theme === undefined) return;
    try {
      localStorage.setItem(STORAGE_KEY, profile.theme);
    } catch {
      // Nothing to do — the preference still works for this session.
    }
  }, [profile?.theme]);

  // Explicit light wins, explicit system follows the OS query, and everything else
  // (never chosen, or explicit dark) defaults to dark.
  const mode: ThemeMode =
    preference === "light" ? "light" : preference === "system" ? (prefersDark ? "dark" : "light") : "dark";

  const theme = useMemo(() => createAppTheme(mode), [mode]);

  // The PWA's status and navigation bar colour is baked into index.html (dark by default) and
  // would otherwise stay that way regardless of which theme is actually on screen.
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme.palette.background.default);
  }, [theme]);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {children}
    </ThemeProvider>
  );
}
