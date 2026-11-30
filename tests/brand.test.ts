import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const read = (path: string) =>
  readFileSync(new URL(`../${path}`, import.meta.url));
const pngSize = (path: string) => {
  const bytes = read(path);
  expect(bytes.subarray(1, 4).toString()).toBe("PNG");
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
};

describe("public brand assets", () => {
  it("provides correctly sized share and install images", () => {
    expect(pngSize("public/brand/og-image.png")).toEqual([1200, 630]);
    expect(pngSize("public/brand/apple-touch-icon.png")).toEqual([180, 180]);
    expect(pngSize("public/brand/icon-192.png")).toEqual([192, 192]);
    expect(pngSize("public/brand/icon-512.png")).toEqual([512, 512]);
  });
  it("references public files and preserves user zoom", () => {
    const html = read("index.html").toString();
    expect(html).toContain("https://patyeventos.pages.dev/brand/og-image.png");
    expect(html).toContain("/site.webmanifest");
    expect(html).not.toMatch(/user-scalable=no|maximum-scale=1/);
    const manifest = JSON.parse(read("public/site.webmanifest").toString());
    expect(manifest.display).toBe("standalone");
    for (const icon of manifest.icons)
      expect(read(`public${icon.src}`).length).toBeGreaterThan(0);
  });
});
