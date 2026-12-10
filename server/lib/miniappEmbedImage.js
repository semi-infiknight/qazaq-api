import path from "path";
import sharp from "sharp";

const LOGO = path.resolve("public/qazaq-stack-logo.svg");
const INK = "#0a0a0a";
const PAPER = "#f2f2f2";
const MUTED = "#b0b0b0";

function escapeXml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function lines(text, size) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const rows = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > size && current) {
      rows.push(current);
      current = word;
    } else {
      current = next;
    }
    if (rows.length === 2) break;
  }
  if (rows.length < 2 && current) rows.push(current);
  if (rows.length === 2 && words.join(" ").length > rows.join(" ").length) {
    rows[1] = `${rows[1].replace(/…$/, "")}…`;
  }
  return rows.slice(0, 2);
}

async function logoPng(width) {
  return sharp(LOGO).resize({ width }).png().toBuffer();
}

async function opaque(pipeline) {
  const png = await pipeline.png().toBuffer();
  return sharp(png).flatten({ background: INK }).png().toBuffer();
}

async function darkPlate(width, height) {
  return sharp({
    create: { width, height, channels: 3, background: INK },
  })
    .png()
    .toBuffer();
}

export function embedSvg({ title, kicker }) {
  const row = lines(title, 32);
  const titleSvg = row
    .map(
      (line, index) =>
        `<text x="72" y="${390 + index * 74}" font-family="DejaVu Sans, sans-serif" font-size="58" font-weight="700" fill="${PAPER}">${escapeXml(line)}</text>`,
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg width="1200" height="800" viewBox="0 0 1200 800" xmlns="http://www.w3.org/2000/svg">
  <rect width="1200" height="800" fill="${INK}"/>
  <text x="72" y="300" font-family="DejaVu Sans, sans-serif" font-size="24" fill="${MUTED}" letter-spacing="2">${escapeXml(String(kicker || "Qazaq Stack").toUpperCase())}</text>
  ${titleSvg}
  <text x="72" y="700" font-family="DejaVu Sans, sans-serif" font-size="26" fill="${MUTED}">Qazaq Stack</text>
</svg>`;
}

const embedCache = new Map();

export async function renderEmbedPng({ title, kicker }) {
  const key = `${kicker}::${title}`;
  if (embedCache.has(key)) return embedCache.get(key);
  const plate = await sharp(Buffer.from(embedSvg({ title, kicker }))).resize(1200, 800).png().toBuffer();
  const logo = await logoPng(280);
  const png = await opaque(sharp(plate).composite([{ input: logo, top: 56, left: 72 }]));
  embedCache.set(key, png);
  if (embedCache.size > 64) embedCache.delete(embedCache.keys().next().value);
  return png;
}

export async function renderIconPng() {
  const plate = await darkPlate(1024, 1024);
  const logo = await logoPng(760);
  return opaque(sharp(plate).composite([{ input: logo, gravity: "centre" }]));
}

export async function renderSplashPng() {
  const plate = await darkPlate(200, 200);
  const logo = await logoPng(168);
  return opaque(sharp(plate).composite([{ input: logo, gravity: "centre" }]));
}

export async function renderOgPng() {
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
  <rect width="1200" height="630" fill="${INK}"/>
  <text x="96" y="390" font-family="DejaVu Sans, sans-serif" font-size="28" fill="${MUTED}">KAZAKHSTAN API DIRECTORY</text>
  <text x="96" y="470" font-family="DejaVu Sans, sans-serif" font-size="32" fill="${MUTED}">Every KZ integration you need</text>
</svg>`;
  const plate = await sharp(Buffer.from(svg)).resize(1200, 630).png().toBuffer();
  const logo = await logoPng(520);
  return opaque(sharp(plate).composite([{ input: logo, top: 120, left: 96 }]));
}
