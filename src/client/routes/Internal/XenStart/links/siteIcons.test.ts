import { existsSync, readdirSync } from "fs";
import { expect, it } from "vitest";
import { SITE_ICONS, siteIcon } from "./siteIcons";

const named = (address: string, label?: string) => siteIcon(address, label)?.match(/([^/]+)\.webp$/)?.[1];

it("has a file for every icon, and no others", () => {
  for (const icon of SITE_ICONS) expect(existsSync(`public/site-icons/${icon}.webp`), icon).toBe(true);
  expect(readdirSync("public/site-icons").filter((file) => file.endsWith(".webp"))).toHaveLength(SITE_ICONS.length);
});

it("knows an app on the local network by its address, its name or its port", () => {
  expect(named("http://homeassistant.local:8123/lovelace")).toBe("home-assistant");
  expect(named("http://192.168.1.5:9000", "My Home Assistant")).toBe("home-assistant");
  expect(named("http://192.168.1.5:32400/web", "192.168.1.5")).toBe("plex");
  expect(named("http://plex-server/")).toBe("plex");
  expect(named("http://nas.lan", "Transmission")).toBe("transmission");
  // What it is called says more than its port.
  expect(named("http://10.0.0.2:8989", "Radarr")).toBe("radarr");
});

it("knows an app on someone's own domain only by its whole name", () => {
  expect(named("https://jellyfin.example.com")).toBe("jellyfin");
  expect(named("https://media.example.com", "Jellyfin")).toBe("jellyfin");
  expect(named("https://blog.example.com", "Plex alternatives")).toBeUndefined();
  expect(named("https://transmission.example.com")).toBeUndefined();
  expect(named("https://example.com:8123")).toBeUndefined();
  expect(named("https://10.example.com:8123")).toBeUndefined();
});

it("knows the websites that don't show the server their icon", () => {
  expect(named("https://mail.google.com/mail/u/0/#inbox")).toBe("gmail");
  expect(named("https://docs.google.com/spreadsheets/d/1")).toBe("google-sheets");
  expect(named("https://docs.google.com/document/d/1")).toBe("google-docs");
  expect(named("https://www.npmjs.com/package/react")).toBe("npm");
  expect(named("https://mail.google.com.example.com")).toBeUndefined();
  expect(named("https://www.google.com")).toBeUndefined();
});
