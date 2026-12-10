import fs from "fs";
import path from "path";
import sharp from "sharp";
import { renderIconPng, renderSplashPng } from "../server/lib/miniappEmbedImage.js";

const dir = path.resolve("public/miniapp");
fs.mkdirSync(dir, { recursive: true });

async function write(name, png, { width, height, noAlpha = false }) {
  const meta = await sharp(png).metadata();
  if (meta.width !== width || meta.height !== height) {
    throw new Error(`${name} is ${meta.width}x${meta.height}, expected ${width}x${height}`);
  }
  if (noAlpha && meta.hasAlpha) {
    throw new Error(`${name} has an alpha channel`);
  }
  fs.writeFileSync(path.join(dir, name), png);
  console.log(`${name} ${meta.width}x${meta.height} alpha=${Boolean(meta.hasAlpha)} ${png.length}b`);
}

const icon = await renderIconPng();
const splash = await renderSplashPng();
await write("icon.png", icon, { width: 1024, height: 1024, noAlpha: true });
await write("splash.png", splash, { width: 200, height: 200, noAlpha: true });
// public/miniapp/og.png and hero.png are the committed hero-animation screenshot; do not overwrite.
console.log("skipping og.png/hero.png (committed hero-animation screenshot)");
