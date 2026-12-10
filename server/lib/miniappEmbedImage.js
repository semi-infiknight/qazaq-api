import sharp from "sharp";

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

function sun(cx, cy, r) {
  return `
    <circle cx="${cx}" cy="${cy}" r="${r + 18}" fill="#E7F6FA"/>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="#F2C14E"/>
    <circle cx="${cx}" cy="${cy}" r="${Math.round(r * 0.62)}" fill="#E2A21B"/>
  `;
}

export function embedSvg({ title, kicker }) {
  const row = lines(title, 28);
  const titleSvg = row
    .map(
      (line, index) =>
        `<text x="96" y="${430 + index * 78}" font-family="DejaVu Sans, sans-serif" font-size="64" font-weight="700" fill="#1C1C1E">${escapeXml(line)}</text>`,
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg width="1200" height="800" viewBox="0 0 1200 800" xmlns="http://www.w3.org/2000/svg">
  <rect width="1200" height="800" fill="#FFFFFF"/>
  <rect x="0" y="0" width="18" height="800" fill="#0C8EA8"/>
  ${sun(1040, 150, 72)}
  <text x="96" y="250" font-family="DejaVu Sans, sans-serif" font-size="28" fill="#0C8EA8" letter-spacing="2">${escapeXml(String(kicker || "Qazaq Stack").toUpperCase())}</text>
  ${titleSvg}
  <text x="96" y="680" font-family="DejaVu Sans, sans-serif" font-size="28" fill="#8E8E93">Qazaq Stack · Kazakhstan APIs</text>
</svg>`;
}

export function iconSvg(size) {
  const c = size / 2;
  const r = Math.round(size * 0.22);
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${size}" height="${size}" fill="#FFFFFF"/>
  <rect x="${Math.round(size * 0.12)}" y="${Math.round(size * 0.12)}" width="${Math.round(size * 0.76)}" height="${Math.round(size * 0.76)}" rx="${Math.round(size * 0.18)}" fill="#E7F6FA"/>
  ${sun(c, c - size * 0.02, r)}
</svg>`;
}

export function ogSvg() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
  <rect width="1200" height="630" fill="#FFFFFF"/>
  <rect width="16" height="630" fill="#0C8EA8"/>
  ${sun(160, 315, 70)}
  <text x="280" y="280" font-family="DejaVu Sans, sans-serif" font-size="28" fill="#0C8EA8">KAZAKHSTAN API DIRECTORY</text>
  <text x="280" y="360" font-family="DejaVu Sans, sans-serif" font-size="72" font-weight="700" fill="#1C1C1E">Qazaq Stack</text>
  <text x="280" y="430" font-family="DejaVu Sans, sans-serif" font-size="32" fill="#8E8E93">Search it. Stack it. Ship it.</text>
</svg>`;
}

async function pngFromSvg(svg, width, height, { flatten = false } = {}) {
  let pipeline = sharp(Buffer.from(svg)).resize(width, height, { fit: "fill" });
  if (flatten) pipeline = pipeline.flatten({ background: "#ffffff" });
  return pipeline.png().toBuffer();
}

const embedCache = new Map();

export async function renderEmbedPng({ title, kicker }) {
  const key = `${kicker}::${title}`;
  if (embedCache.has(key)) return embedCache.get(key);
  const png = await pngFromSvg(embedSvg({ title, kicker }), 1200, 800);
  embedCache.set(key, png);
  if (embedCache.size > 64) embedCache.delete(embedCache.keys().next().value);
  return png;
}

export async function renderIconPng() {
  return pngFromSvg(iconSvg(1024), 1024, 1024, { flatten: true });
}

export async function renderSplashPng() {
  return pngFromSvg(iconSvg(200), 200, 200, { flatten: true });
}

export async function renderOgPng() {
  return pngFromSvg(ogSvg(), 1200, 630);
}
