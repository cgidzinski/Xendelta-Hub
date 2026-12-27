# XenSuite design language

Flat, outlined surfaces on one brand blue. Surfaces are separated by a 1px border, not by shadow.

The full design system (every colour per theme, type, spacing, radii, writing and accessibility rules) is
`docs/design-system/`, kept in step with the theme by `theme/designSystem.test.ts`. Mock new screens from it.

## Tokens
| Token | Where | Use |
|---|---|---|
| `RADIUS` (`sm 4px`, `md 6px`, `lg 8px`, `xl 10px`, `pill`) | `theme/index.ts` | `borderRadius: RADIUS.lg`. Cards 8px, buttons 6px, dialogs 10px come from the theme. |
| `PAGE_MAX_WIDTH` | `theme/index.ts` | via `<PageContainer width=...>` |
| `brandGradient(theme)` | `theme/index.ts` | wordmarks, brand accents |
| `NEON`, `secondary` | `theme/index.ts` | public-page accent only, one gradient per page |
| `GEM_COLOR` | `theme/index.ts` | gem currency icon |
| `cardSx`, `sectionLabelSx`, `pageTitleSx`, `overlayButtonSx` | `ui/surfaceStyles.ts` | outlined surface, label, title, buttons over images |
| `CHART_COLORS` etc. | `ui/chartColors.ts` | every chart and label chip |

## Components (`components/ui/`)
`PageContainer` > `PageHeader` > content (`DetailHeader` instead of `PageHeader` for pages inside a book or group: back arrow, name, actions, tabs). `SectionCard` / `SectionLabel` for grouped content,
`EmptyState` / `ListSkeleton` for empty and loading,
`ResponsiveDialog` for dialogs (full screen on phones; `sheet` makes it a bottom sheet there, for a few quick choices), `Banner` for fixed status strips.
`useConfirm()` (`ConfirmProvider`) for every confirmation: never `window.confirm` or a hand-rolled dialog. `ImageLightbox` for viewing an image full-screen.
Sign-in, sign-up and reset share `components/auth/AuthSplitLayout`.
Sub-apps with a left sidebar (XenDrive, XenNote) spread `railPanelSx`, `railItemSx` and `railNewButtonSx` from `ui/railStyles.ts`, so the rails stay identical.

## Rules
- Colours come from the theme (`primary.main`, `text.secondary`, `alpha(theme.palette.x, n)`). No hex or `rgba()`
  literals in pages. Exceptions: third-party brand marks
  (`AuthButton`), the files listed in `designLint.test.ts`.
- Cards are outlined, never raised. Do not pass `elevation` to `Paper`/`Card`; menus and snackbars keep theirs.
  Menus and popovers also get an outline and a lighter dark-mode fill from the theme; don't set those per menu.
- One page title per page, via `PageHeader` (h5, `component="h1"`).
- Pick radii from `RADIUS`; do not invent values.
- Fonts: Roboto ships with the app. Use `FONT_SANS` / `FONT_MONO` from `theme/index.ts`, never a hand-written
  `fontFamily` or a bare `monospace` (`theme/fonts.test.ts` fails on one).
- Contrast: text 4.5:1 and control edges 3:1 in both themes (`theme/contrast.test.ts`). `text.disabled` is content
  here (section labels, empty-state icons), so it passes 4.5:1 too. `divider` is decorative: never a control's only edge.
- Use `EmptyState` when a list is empty and a skeleton when the final shape is known.
- Skeletons must look like what replaces them: `ListSkeleton` for rows, `ListSkeleton columns={...}` for a grid
  (pass the real grid's column counts), `DetailSkeleton` for a detail page, and a purpose-built one (like
  `BillingSkeleton`) when the page has its own layout. They wait 300 ms before showing and then fade in, so a fast
  load never flashes one. Don't use a row skeleton for a grid or a detail page.
