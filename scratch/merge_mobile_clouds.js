const sharp = require("sharp");
const path = require("path");

const W = 1152;
const H = 1158; // 648 + 648 - Math.round(1152 * 0.12)

const img1Path = path.join(__dirname, "../public/images/cloud_small_1.webp");
const img2Path = path.join(__dirname, "../public/images/cloud_small_2.webp");
const outPath = path.join(__dirname, "../public/images/mobile_clouds_merged.webp");

async function prepareLayer(srcPath, { width, flop = false, opacity = 1, cropLeft = 0, cropTop = 0 }) {
  let pipeline = sharp(srcPath).ensureAlpha();
  if (flop) pipeline = pipeline.flop();
  const height = Math.round((width / 1152) * 648);
  pipeline = pipeline.resize(width, height);

  let { data, info } = await pipeline.raw().toBuffer({ resolveWithObject: true });

  if (opacity < 1) {
    for (let i = 3; i < data.length; i += 4) {
      data[i] = Math.round(data[i] * opacity);
    }
  }

  // Crop to what fits inside the [0..W, 0..H] canvas
  const srcX = Math.max(0, -cropLeft);
  const srcY = Math.max(0, -cropTop);
  const dstX = Math.max(0, cropLeft);
  const dstY = Math.max(0, cropTop);
  const extractW = Math.min(info.width - srcX, W - dstX);
  const extractH = Math.min(info.height - srcY, H - dstY);

  const cropped = await sharp(data, {
    raw: { width: info.width, height: info.height, channels: info.channels },
  })
    .extract({ left: srcX, top: srcY, width: extractW, height: extractH })
    .png()
    .toBuffer();

  return { input: cropped, left: dstX, top: dstY };
}

async function main() {
  const layers = await Promise.all([
    // 1. Original upper in-flow cloud
    prepareLayer(img1Path, { width: 1152, cropLeft: 0, cropTop: 0, opacity: 1 }),
    // 2. Original lower in-flow cloud (-12vw overlap)
    prepareLayer(img2Path, { width: 1152, cropLeft: 0, cropTop: 510, opacity: 1 }),
    // 3. top-[2%] left-[-10%] w-[120%] scale-x-[-1] opacity-95
    prepareLayer(img2Path, { width: 1382, flop: true, cropLeft: -115, cropTop: 23, opacity: 0.95 }),
    // 4. top-[10%] left-[-10%] w-[120%] scale-x-[-1] opacity-95
    prepareLayer(img1Path, { width: 1382, flop: true, cropLeft: -115, cropTop: 116, opacity: 0.95 }),
    // 5. top-[22%] left-[-10%] w-[120%] opacity-95
    prepareLayer(img2Path, { width: 1382, cropLeft: -115, cropTop: 255, opacity: 0.95 }),
    // 6. top-[30%] left-[-12%] w-[124%] scale-x-[-1] opacity-90
    prepareLayer(img1Path, { width: 1428, flop: true, cropLeft: -138, cropTop: 347, opacity: 0.9 }),
    // 7. bottom-[4%] left-[-10%] w-[120%] scale-x-[-1] opacity-90
    prepareLayer(img2Path, { width: 1382, flop: true, cropLeft: -115, cropTop: H - 46 - 778, opacity: 0.9 }),
    // 8. bottom-[-6%] left-[-10%] w-[120%] opacity-85
    prepareLayer(img1Path, { width: 1382, cropLeft: -115, cropTop: H + 69 - 778, opacity: 0.85 }),
  ]);

  // 9. Soft bottom gradient fade into #0B1D32 (bottom 28%)
  const gradH = Math.round(H * 0.28);
  const svgGradient = Buffer.from(
    `<svg width="${W}" height="${gradH}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#0B1D32" stop-opacity="0"/>
          <stop offset="100%" stop-color="#0B1D32" stop-opacity="1"/>
        </linearGradient>
      </defs>
      <rect width="${W}" height="${gradH}" fill="url(#g)"/>
    </svg>`
  );
  layers.push({ input: svgGradient, left: 0, top: H - gradH });

  await sharp({
    create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite(layers)
    .webp({ quality: 88, alphaQuality: 90 })
    .toFile(outPath);

  const meta = await sharp(outPath).metadata();
  const fs = require("fs");
  const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
  console.log(`Created ${outPath} (${meta.width}x${meta.height}, ${kb} KB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

