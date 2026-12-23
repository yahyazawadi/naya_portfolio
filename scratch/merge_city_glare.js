const sharp = require("sharp");
const path = require("path");
const fs = require("fs");

const srcPath = path.join(__dirname, "../public/images/cityglare5.webp");
const outPath = path.join(__dirname, "../public/images/cityglare_doubled.webp");

async function main() {
  const base = sharp(srcPath).ensureAlpha();
  const meta = await base.metadata();
  const W = meta.width;
  const H = meta.height;

  // Inner duplicate is shifted translate-x-[-8%] translate-y-[8%] at opacity 0.7
  const padLeft = Math.round(W * 0.08);
  const padBottom = Math.round(H * 0.08);
  const canvasW = W + padLeft;
  const canvasH = H + padBottom;

  // Resize down slightly from 1922px? Keep full crisp resolution first, or cap at 1200px?
  // Wait: user said ZERO visual change -> keep full 1922px native geometry!
  const baseBuf = await sharp(srcPath).ensureAlpha().png().toBuffer();

  const { data: dupRaw, info: dupInfo } = await sharp(srcPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  for (let i = 3; i < dupRaw.length; i += 4) {
    dupRaw[i] = Math.round(dupRaw[i] * 0.7);
  }

  const dupBuf = await sharp(dupRaw, {
    raw: { width: dupInfo.width, height: dupInfo.height, channels: dupInfo.channels },
  })
    .png()
    .toBuffer();

  await sharp({
    create: { width: canvasW, height: canvasH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([
      { input: baseBuf, left: padLeft, top: 0 },
      { input: dupBuf, left: 0, top: padBottom },
    ])
    .webp({ quality: 88, alphaQuality: 90 })
    .toFile(outPath);

  const outMeta = await sharp(outPath).metadata();
  const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
  console.log(`Created ${outPath} (${outMeta.width}x${outMeta.height}, ${kb} KB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

