const sharp = require("sharp");
const path = require("path");
const fs = require("fs");

const srcPath = path.join(__dirname, "../public/images/nayaherself.webp");
const outPath = path.join(__dirname, "../public/images/nayaherself_shadow.webp");

async function main() {
  const W = 1200;
  const H = 1697;

  // Match CSS drop-shadow-[0_45px_45px_rgba(0,0,0,0.8)] at ~800px rendered width
  const scale = W / 800; // 1.5x natural pixels
  const offsetY = Math.round(45 * scale); // 68px
  const sigma = (45 * scale) / 2; // 33.75 (CSS blur radius ~= 2 * Gaussian sigma)

  const padX = 100;
  const padTop = 60;
  const padBottom = 175;
  const canvasW = W + padX * 2; // 1400
  const canvasH = H + padTop + padBottom; // 1932

  // 1. Original sharp character PNG
  const charBuf = await sharp(srcPath).ensureAlpha().png().toBuffer();

  // 2. Build solid black silhouette from character alpha, shifted by offsetY, then blurred
  const { data: raw, info } = await sharp(srcPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  for (let i = 0; i < raw.length; i += 4) {
    raw[i] = 0; // R
    raw[i + 1] = 0; // G
    raw[i + 2] = 0; // B
    raw[i + 3] = Math.round(raw[i + 3] * 0.8); // rgba(0,0,0,0.8)
  }

  const silhouette = await sharp(raw, {
    raw: { width: info.width, height: info.height, channels: info.channels },
  })
    .png()
    .toBuffer();

  const shadowLayer = await sharp({
    create: { width: canvasW, height: canvasH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: silhouette, left: padX, top: padTop + offsetY }])
    .blur(sigma)
    .png()
    .toBuffer();

  // 3. Composite character over pre-baked shadow
  await sharp({
    create: { width: canvasW, height: canvasH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([
      { input: shadowLayer, left: 0, top: 0 },
      { input: charBuf, left: padX, top: padTop },
    ])
    .webp({ quality: 90, alphaQuality: 92 })
    .toFile(outPath);

  const meta = await sharp(outPath).metadata();
  const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
  console.log(`Created ${outPath} (${meta.width}x${meta.height}, ${kb} KB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

