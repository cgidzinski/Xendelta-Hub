# XenSuite

XenSuite is one place for the apps you share with the people around you: XenSplit, XenBudget, XenNote, XenKitchen,
XenDrive, XenRoutine and the rest, plus chat, calls and a Home feed. This system is its look, taken from the code
(`src/client/theme/index.ts` and `src/client/components/ui/`). Use it for every new screen and every mockup of one,
so a new app looks like it was always part of the hub.

**In one line:** flat, outlined surfaces on one brand blue. Surfaces are separated by a 1px border, not by shadow.

## Visual foundations

### Colour
- **Dark is the default.** Anyone who never chose a theme gets `dark`. Design in dark first, then check light.
- **One brand blue, `primary`.** It is a different shade per theme on purpose: `#2196f3` on the dark ground,
  `#1565c0` on the light one, so it passes contrast on both. Use it for the main action, links, the active tab
  underline and selection. A screen has one blue filled button at most.
- **Neutrals are MUI's, tuned for contrast.** Text is `text-primary`, then `text-secondary` for subtitles and metadata, then
  `text-disabled` for section labels and empty-state icons. Never pick a grey by hand.
- **Ground and paper.** In dark, `bg-default` and `bg-paper` are the same `#121212`; a card is only its `divider`
  border. In light, the ground is a faintly cool `#f6f7f9` and cards are white.
- **Selection** is `primary-selected` (primary at 14%) with `primary` text: rail items, chips, toggles.
- **State colours** (`error`, `warning`, `success`, `info`) mean a state and nothing else. They are not accents.
- **Charts and label chips** use `chart-1` … `chart-8` in that order. The set is checked for colour-blind
  separation; don't swap in other hues. Comparing amounts per category uses one hue (`chart-1`) with the category
  named on the axis. Money out is `chart-2`, money in `chart-3`.
- **Public pages only:** `secondary` magenta and the `neon-*` stops are for the landing, features, blog and sign-in
  pages, one gradient per page at most. They never appear inside the signed-in app.
- **No hex or `rgba()` literals in app code.** Colours come from the theme (`primary.main`, `text.secondary`,
  `alpha(theme.palette.x, n)`). `src/client/designLint.test.ts` fails on new literals.

### Surfaces and elevation
- Cards are **outlined, never raised**: 1px `divider` border, `radius-lg` (8px), no shadow, no `elevation`.
- The border is the elevation system. Don't add shadows, coloured left-edge bars or tinted card fills to set
  things apart; use spacing, a `SectionLabel`, or a divider.
- Menus and popovers float over content: `bg-raised` fill, 1px `divider` border and MUI's shadow, all from the theme.
  Snackbars keep MUI's shadow.
- Photos with buttons on top use `overlay-scrim` behind the icon button.

### Shape
Pick from the radius scale; never invent a value.
`radius-sm` 4px chips and inputs · `radius-md` 6px buttons · `radius-lg` 8px cards · `radius-xl` 10px dialogs
(square when full-screen on a phone) · `radius-pill` badges and status pills.

### Type
- **Roboto, bundled with the app** (`@fontsource-variable/roboto`, the variable font, so every weight from 100 to
  900 exists, including the 600 the headings use). It is the same on every device. The stack is `FONT_SANS`:
  `"Roboto Variable", "Roboto", "Helvetica", "Arial", sans-serif`. Mockups load Roboto (Google Fonts or `fonts/`).
- **Code** (inline code, API keys, file previews, CSV column names) uses `FONT_MONO`: `ui-monospace, SFMono-Regular,
  Menlo, Consolas, "Liberation Mono", "Roboto Mono", "Courier New", monospace`. Never a bare `monospace`, which is
  Courier on many systems. Raw `<code>`, `<pre>`, `<kbd>` and `<samp>` get it from the theme.
- Never write a `fontFamily` by hand in a page: `theme/fonts.test.ts` fails on it. Use `FONT_SANS` or `FONT_MONO`.
- **One page title per page**, `page-title` (24px, 700, −0.02em), through `PageHeader`.
- Headings are 600 weight with slightly tight letter-spacing. Body sizes are MUI's defaults (16px `body1`, 14px
  `body2`) and are tuned for dense tables: don't change them.
- **Buttons and tabs are sentence case** ("New form", not "NEW FORM").
- **Section labels** are 12px, 600, uppercase, 0.5px letter-spacing, in `text-disabled`.

### Space and layout
- Base unit 8px (`theme.spacing(1)`). Spacing tokens are the steps the app actually uses.
- **Every page** sits in `PageContainer`: 1200px (`page-default`), 900px for forms, settings and detail pages
  (`page-narrow`), 1536px for dashboards (`page-wide`). Gutters 12px on phones, 24px on desktop. Bottom margin
  80px on phones so content clears the bottom navigation.
- Sub-apps that browse in a sidebar (XenDrive, XenNote) use the 256px rail (`rail-width`): 44px rows, 8px radius,
  `action-hover` on hover, `primary-selected` when active.
- Touch targets are at least 44px.

### Iconography
- Material Icons (`@mui/icons-material`), outlined or filled to match the neighbouring icons, coloured by
  `currentColor`. Each app has one icon in `src/client/constants/apps.ts` (XenKitchen is `RestaurantMenu`).
- Icon-only buttons always have an `aria-label`. No emoji as icons or section markers.
- `gem` (`#26c6da`) colours the gem currency icon and nothing else.

## Components

Use these from `src/client/components/ui/` before writing your own. Mockups should draw the same pieces.

| Component | Use it for |
| --- | --- |
| `PageContainer` | Width, gutters and vertical rhythm of every routed page. |
| `PageHeader` | The top of a top-level page: title, optional subtitle, actions on the right, optional back arrow. |
| `DetailHeader` | A page one level inside something (a book, a group, a form): back arrow, the thing's name, actions, and tabs underneath. `bordered` makes it a full-width strip. |
| `SectionLabel` | The uppercase label above a group of content. |
| `SectionCard` | An outlined card with a section label and an optional one-line description; every settings section. `danger` gives it an `error` border. |
| `EmptyState` | A list with nothing in it: a 64px `action-hover` circle with the icon in `text-disabled`, a `subtitle1` heading, a `body2` line and usually the button that creates the first item. |
| `ListSkeleton`, `DetailSkeleton` | Loading. They wait 300 ms before showing, so fast loads never flash. Match the real shape (pass a grid's column counts). |
| `ResponsiveDialog` | Every dialog. Full-screen on phones. |
| `useConfirm()` | Every "are you sure?". Never `window.confirm` or a hand-made dialog. |
| `Banner` | A fixed full-width strip for install, update, offline or push prompts. |
| `ImageLightbox` | Showing a picture full-screen. |
| `UploadProgress` | A long upload's progress bar. |

Buttons are MUI `Button` with the theme's 6px radius and no shadow: `contained` for the one main action, `outlined`
for secondary, `text` for low-key actions in a card's footer. Text fields keep MUI's default size unless the whole
form uses `size="small"`.

## Writing

The words are for the people who use the apps, never for developers or admins.
- Say what a person can **do**: "Share a note with a link anyone can open."
- Plain words, short sentences, sentence case. Name things the way people know them (a *photo*, not an *upload*;
  *people*, not *members list*).
- Buttons say exactly what happens: "Save", "New form", "Copy link". A confirmation names the thing: "Delete
  'Summer barbecue RSVP'?"
- Errors say what went wrong and how to fix it, with no apology.
- Say the product's name as **XenSuite** and each app as written in the registry (XenSplit, XenBudget, XenNote,
  XenKitchen, XenDrive, XenRoutine, XenLink, XenStart). In code, use `BRAND_NAME`.
- Money shows with `formatMoney` (XenBudget uses a bare `$`).

## Accessibility
Every colour pair the app uses passes WCAG 2.2 AA in both themes, and `src/client/theme/contrast.test.ts` fails if one
stops passing:
- Text (`text-primary`, `text-secondary`, `text-disabled`, `primary` and the state colours) is at least 4.5:1 on the
  page ground and on cards.
- A contained primary button's label (`primary-contrast`) is at least 4.5:1: near-black on the dark-theme blue,
  white on the light-theme blue.
- A control's edge is at least 3:1: text fields and selects use `input-outline`, switches `switch-track`.
- `divider` is decorative (about 1.4:1). It outlines cards whose content identifies them and is never the only
  edge of a control.
- Charts use `chart-1` … `chart-8`, each at least 3:1 on both grounds.
- Real buttons and links, a visible focus ring, `aria-label` on icon-only buttons, a label on every field.
- Pick new colours by measuring, not by eye. A pair that looks fine on a bright screen can fail on a dim one.

## Logo

The app icon is a cream (`logo-mark`) open triangle on a warm charcoal square (`logo-ground`), in
`assets/Logos/` of the published system (in the repository: `public/android-chrome-512x512.png`, with the other sizes beside it). It is used as the PWA and favicon icon. Inside the app the name is set as text
in `primary-light`, or with `brandGradient` (`primary-light` to `primary-dark`) on public pages. There is no vector wordmark.

## Where this lives
- **In the repository:** `docs/design-system/` holds the same `README.md`, `tokens.json` and cover. The code is the
  source of truth: `src/client/theme/designSystem.test.ts` fails when `tokens.json` and the theme disagree, so a
  colour change updates both in the same PR.
- **As a published design system:** the "XenSuite" design system on claude.ai, used for mockups. After changing the
  files in `docs/design-system/`, republish them there so new mockups pick the change up.

## Not synced

- **Fonts:** `fonts/` holds Roboto's Latin and Latin Extended files (upright and italic, SIL Open Font License). The app
  also ships Cyrillic, Greek, Vietnamese and symbol subsets from the same package.
- **Components:** not built into a live bundle. The table above lists them; the code is in `src/client/components/ui/`.
- **Not tokenised:** `brandGradient` (a CSS gradient, built from `primary-light` → `primary-dark`) and the
  `rgba(255, 255, 255, 0.8)` light overlay button.
