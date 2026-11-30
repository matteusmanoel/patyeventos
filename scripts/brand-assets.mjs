// Reproducible brand derivatives: compose the supplied logo, never redraw it.
// Run: node scripts/brand-assets.mjs (sharp is provided by Wrangler).
import { readFile, writeFile, mkdir } from "node:fs/promises";
import sharp from "sharp";
const output = new URL("../public/brand/", import.meta.url);
await mkdir(output, { recursive: true });
const source = await readFile(
  new URL("../assets/brand/paty-eventos-logo-original.png", import.meta.url),
);
const logo = `data:image/png;base64,${source.toString("base64")}`;
const roundLogo = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="960" viewBox="0 0 960 960"><defs><clipPath id="round"><circle cx="480" cy="480" r="478"/></clipPath></defs><image href="${logo}" width="960" height="960" clip-path="url(#round)"/></svg>`;
await writeFile(new URL("logo-round.svg", output), roundLogo);
await sharp(Buffer.from(roundLogo))
  .resize(512, 512)
  .png()
  .toFile(new URL("logo-round.png", output).pathname);
const icon = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><rect width="512" height="512" rx="96" fill="#171717"/><defs><clipPath id="round"><circle cx="256" cy="256" r="228"/></clipPath></defs><image href="${logo}" x="28" y="28" width="456" height="456" clip-path="url(#round)"/></svg>`;
await writeFile(new URL("favicon.svg", output), icon);
for (const size of [32, 180, 192, 512]) {
  const name =
    size === 180
      ? "apple-touch-icon.png"
      : size === 32
        ? "favicon-32.png"
        : `icon-${size}.png`;
  await sharp(Buffer.from(icon))
    .resize(size, size)
    .png()
    .toFile(new URL(name, output).pathname);
}
// ICO supports a PNG image payload; include 32px for legacy browser bookmarks.
const png = await readFile(new URL("favicon-32.png", output));
const header = Buffer.alloc(22);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(1, 4);
header[6] = 32;
header[7] = 32;
header.writeUInt16LE(1, 10);
header.writeUInt16LE(32, 12);
header.writeUInt32LE(png.length, 14);
header.writeUInt32LE(22, 18);
await writeFile(new URL("favicon.ico", output), Buffer.concat([header, png]));
const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="#10100f"/><stop offset="1" stop-color="#25221c"/></linearGradient><clipPath id="mark"><circle cx="278" cy="315" r="198"/></clipPath></defs>
<rect width="1200" height="630" fill="url(#bg)"/><rect x="32" y="32" width="1136" height="566" rx="12" fill="none" stroke="#a98a3c" stroke-opacity=".5"/>
<image href="${logo}" x="80" y="117" width="396" height="396" clip-path="url(#mark)"/>
<path d="M540 167h64" stroke="#c9a54b" stroke-width="3"/>
<text x="540" y="261" font-family="Georgia,serif" font-size="64" fill="#faf7ed">Paty Eventos</text>
<text x="544" y="321" font-family="Arial,sans-serif" font-size="25" letter-spacing="4" fill="#d2b469">DECORAÇÃO &amp; LOCAÇÃO</text>
<path d="M544 361h538" stroke="#a98a3c" stroke-opacity=".4"/>
<text x="544" y="414" font-family="Arial,sans-serif" font-size="25" fill="#dedbd2">Cada detalhe para o seu evento.</text>
</svg>`;
await writeFile(new URL("og-image.svg", output), og);
await sharp(Buffer.from(og))
  .png()
  .toFile(new URL("og-image.png", output).pathname);
console.log("Brand assets generated in public/brand");
