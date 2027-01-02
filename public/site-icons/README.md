# Site icons

Icons XenStart shows for links whose own icon can't be looked up (`src/client/routes/Internal/XenStart/links/siteIcons.ts`).
Served from this site, so showing one asks nobody else.

- Source: https://github.com/homarr-labs/dashboard-icons (downloaded 2027-01-01), Apache-2.0: see `LICENSE.txt`
- Changes: resized to 96 x 96 WebP. Mostly black or white ones are on a square of the other, so they show on any page.
- The logos are trademarks of their owners and only point to their own products.

To add one: put its name in `scripts/update-site-icons.ts` and run `npx tsx scripts/update-site-icons.ts`, which downloads it
and lists it in `siteIconIndex.json` (a test checks that the two match).
