const sharp = require("sharp");
const path = require("path");
const fs = require("fs");

const SLOT_H = 720;
const SLOT_W = 1280; // 16:9 reference width (matches h-[56.25vw] on w-full)
const DX = Math.round(SLOT_W * 0.05); // 64px
const DY = Math.round(SLOT_H * 0.03); // 22px
const CANVAS_W = 2600; // Covers ultra-wide monitors with room to spare
const CANVAS_H = SLOT_H + DY * 2; // 764px (exact symmetry for centered flex box)

async function prepareCloud(variantNum, { flop = false, opacity = 1, dx = 0, dy = 0 }) {
  const srcPath = path.join(__dirname, `../public/images/cloud_variant_${variantNum}.webp`);
  let pipeline = sharp(srcPath).ensureAlpha();
  if (flop) pipeline = pipeline.flop();
  pipeline = pipeline.resize({ height: SLOT_H });

  const { data, info } = await pipeline.raw().toBuffer({ resolveWithObject: true });

  if (opacity < 1) {
    for (let i = 3; i < data.length; i += 4) {
      data[i] = Math.round(data[i] * opacity);
    }
  }

  // Desired top-left on canvas (centered + dx/dy)
  const targetLeft = Math.round((CANVAS_W - info.width) / 2) + dx;
  const targetTop = DY + dy;

  // Crop to [0..CANVAS_W, 0..CANVAS_H]
  const srcX = Math.max(0, -targetLeft);
  const srcY = Math.max(0, -targetTop);
  const dstX = Math.max(0, targetLeft);
  const dstY = Math.max(0, targetTop);
  const extractW = Math.min(info.width - srcX, CANVAS_W - dstX);
  const extractH = Math.min(info.height - srcY, CANVAS_H - dstY);

  const buf = await sharp(data, {
    raw: { width: info.width, height: info.height, channels: info.channels },
  })
    .extract({ left: srcX, top: srcY, width: extractW, height: extractH })
    .png()
    .toBuffer();

  return { input: buf, left: dstX, top: dstY };
}

async function buildGroup(groupIndex) {
  const pick = (offset) => ((groupIndex * 2 + offset) % 6) + 1;

  const layers = await Promise.all([
    prepareCloud(pick(0), { flop: false, opacity: 1.0, dx: 0, dy: 0 }),
    prepareCloud(pick(1), { flop: true, opacity: 0.95, dx: 0, dy: 0 }),
    prepareCloud(pick(2), { flop: false, opacity: 0.9, dx: DX, dy: -DY }),
    prepareCloud(pick(3), { flop: true, opacity: 0.85, dx: -DX, dy: DY }),
  ]);

  const outPath = path.join(__dirname, `../public/images/cloud_group_${groupIndex}.webp`);
  await sharp({
    create: { width: CANVAS_W, height: CANVAS_H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite(layers)
    .webp({ quality: 86, alphaQuality: 88 })
    .toFile(outPath);

  const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
  console.log(`Created cloud_group_${groupIndex}.webp (variants ${pick(0)},${pick(1)},${pick(2)},${pick(3)} -> ${CANVAS_W}x${CANVAS_H}, ${kb} KB)`);
}

async function main() {
  for (let g = 0; g < 3; g++) {
    await buildGroup(g);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

