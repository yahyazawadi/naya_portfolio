import test from 'node:test';
import assert from 'node:assert/strict';
import { createAdminToken, verifyAdminToken } from '../lib/authToken.ts';
import { DEFAULT_SITE_CONTENT, type SiteContentData } from '../lib/siteContentDefaults.ts';

// ── 1. HMAC-SHA256 Admin Session Token Tests ─────────────────────────────────
test('createAdminToken and verifyAdminToken accept valid token', async () => {
  const secret = 'test-secret-key';
  const token = await createAdminToken(secret);
  assert.match(token, /^admin\.\d+\.[0-9a-f]{64}$/);
  assert.equal(await verifyAdminToken(token, secret), true);
});

test('verifyAdminToken rejects tampered, static, wrong-secret, and expired tokens', async () => {
  const secret = 'test-secret-key';
  const token = await createAdminToken(secret);

  assert.equal(await verifyAdminToken('authenticated', secret), false);
  assert.equal(await verifyAdminToken(token, 'wrong-secret'), false);

  const tampered = token.slice(0, -1) + (token.endsWith('0') ? '1' : '0');
  assert.equal(await verifyAdminToken(tampered, secret), false);

  // Expired (> 24h ago)
  const oldIssuedAt = Date.now() - 25 * 60 * 60 * 1000;
  const expiredToken = `admin.${oldIssuedAt}.${token.split('.')[2]}`;
  assert.equal(await verifyAdminToken(expiredToken, secret), false);
});

// ── 2. Cloudflare D1 Site Content Persistence Tests ───────────────────────────
test('SiteContentData round-trips through D1 site_content table SQL', () => {
  const store = new Map<string, string>();
  const mockDb = {
    prepare(sql: string) {
      return {
        bind(...args: any[]) {
          return {
            async run() {
              if (sql.includes('INSERT INTO site_content')) {
                store.set('main', String(args[0]));
              }
            },
            async first() {
              if (sql.includes('SELECT value FROM site_content')) {
                const val = store.get(String(args[0]));
                return val ? { value: val } : null;
              }
              return null;
            },
          };
        },
      };
    },
  };

  const updated: SiteContentData = {
    ...DEFAULT_SITE_CONTENT,
    aboutBio2: 'Updated Spacetoon role',
    categories: [
      ...DEFAULT_SITE_CONTENT.categories.slice(1),
      DEFAULT_SITE_CONTENT.categories[0],
      {
        src: '/images/custom.webp',
        title: 'Comics',
        subtitle: 'Short stories',
        href: '/digital-art',
        type: 'wide',
      },
    ],
  };

  return (async () => {
    await mockDb
      .prepare('INSERT INTO site_content (key, value) VALUES (\'main\', ?)')
      .bind(JSON.stringify(updated))
      .run();

    const row = (await mockDb
      .prepare('SELECT value FROM site_content WHERE key = ?')
      .bind('main')
      .first()) as { value: string } | null;

    assert.ok(row);
    const parsed = JSON.parse(row.value) as SiteContentData;
    assert.equal(parsed.aboutBio2, 'Updated Spacetoon role');
    assert.equal(parsed.categories.length, 5);
    assert.equal(parsed.categories[4].title, 'Comics');
    assert.equal(parsed.categories[0].title, 'Traditional Art & Crafts');
  })();
});

test('DEFAULT_SITE_CONTENT has updated bio and no crafts typo', () => {
  assert.ok(DEFAULT_SITE_CONTENT.aboutBio1.includes('Damascus University'));
  assert.ok(DEFAULT_SITE_CONTENT.aboutBio2.includes('Spacetoon'));
  const trad = DEFAULT_SITE_CONTENT.categories.find((c) => c.href === '/traditional-art');
  assert.ok(trad);
  assert.ok(trad.subtitle.includes('crafts'));
  assert.equal(trad.subtitle.includes('craftrs'), false);
});

// ── 3. Justified Row Gallery Logic Tests ──────────────────────────────────────
function buildRows(ratios: number[], targetRatio: number, maxPerRow: number) {
  const built: number[][] = [];
  let currentRow: number[] = [];
  let currentSum = 0;

  ratios.forEach((ratio, index) => {
    if (currentRow.length > 0 && (currentRow.length >= maxPerRow || currentSum + ratio > targetRatio)) {
      built.push(currentRow);
      currentRow = [];
      currentSum = 0;
    }
    currentRow.push(index);
    currentSum += ratio;
  });
  if (currentRow.length > 0) built.push(currentRow);
  return built;
}

test('buildRows places two 16:9 videos side-by-side and caps portraits on medium screens', () => {
  // Two 16:9 videos (ratio ~1.778 each -> sum 3.556 <= 3.7)
  const videoRows = buildRows([16 / 9, 16 / 9, 16 / 9], 3.7, 3);
  assert.deepEqual(videoRows, [[0, 1], [2]]);

  // Three portrait images (ratio ~0.65 each) on medium screens (max 2 per row)
  const mdPortraitRows = buildRows([0.65, 0.65, 0.65], 3.7, 2);
  assert.deepEqual(mdPortraitRows, [[0, 1], [2]]);

  // Three portrait images on wide desktop (max 3 per row)
  const lgPortraitRows = buildRows([0.65, 0.65, 0.65], 3.7, 3);
  assert.deepEqual(lgPortraitRows, [[0, 1, 2]]);
});


import { parseSubtitles, getActiveCue, parseTimestamp, isArabicText } from '../utils/subtitleParser.js';

// ── 4. Auth Token Edge Cases ──────────────────────────────────────────────────
test('verifyAdminToken rejects malformed, empty, future, and wrong-role tokens', async () => {
  const secret = 'test-secret-key';
  assert.equal(await verifyAdminToken(undefined, secret), false);
  assert.equal(await verifyAdminToken('', secret), false);
  assert.equal(await verifyAdminToken('admin.123', secret), false);
  assert.equal(await verifyAdminToken('user.123456.abcdef', secret), false);
  assert.equal(await verifyAdminToken('admin.notanumber.abcdef', secret), false);
  assert.equal(await verifyAdminToken(await createAdminToken(secret), undefined), false);

  const futureToken = `admin.${Date.now() + 60_000}.${'a'.repeat(64)}`;
  assert.equal(await verifyAdminToken(futureToken, secret), false);
});

// ── 5. Video URL & Poster Parsing Tests ───────────────────────────────────────
const isVideo = (src: string) => {
  const videoExtensions = ['.mp4', '.webm', '.ogg', '.mov'];
  return videoExtensions.some((ext) => src.toLowerCase().split('?')[0].endsWith(ext));
};

const cleanVideoUrl = (src: string) => (src && src.includes('?poster=') ? src.split('?poster=')[0] : src);

const extractPosterUrl = (src: string) => {
  if (src && src.includes('?poster=')) {
    try {
      return decodeURIComponent(src.split('?poster=')[1].split('&')[0]);
    } catch {
      return undefined;
    }
  }
  return undefined;
};

test('isVideo, cleanVideoUrl, and extractPosterUrl handle media URLs and posters', () => {
  const poster = 'https://cdn.naya.pics/thumb%201.webp';
  const videoWithPoster = `https://cdn.naya.pics/anim.webm?poster=${encodeURIComponent(poster)}`;

  assert.equal(isVideo(videoWithPoster), true);
  assert.equal(isVideo('https://cdn.naya.pics/clip.MP4'), true);
  assert.equal(isVideo('https://cdn.naya.pics/art.webp'), false);

  assert.equal(cleanVideoUrl(videoWithPoster), 'https://cdn.naya.pics/anim.webm');
  assert.equal(extractPosterUrl(videoWithPoster), poster);
  assert.equal(extractPosterUrl('https://cdn.naya.pics/art.webp'), undefined);
});

// ── 6. Section Reordering & Gallery Normalization Tests ──────────────────────
test('section reordering swaps only within the target category and preserves order', () => {
  const groups = [
    { id: 1, category: 'digital-art', title: 'Character Art', displayOrder: 0 },
    { id: 2, category: 'digital-art', title: 'Illustrations and Other', displayOrder: 1 },
    { id: 3, category: 'graphic-design', title: 'Clima Medix', displayOrder: 0 },
  ];

  const move = (items: typeof groups, id: number, dir: 'up' | 'down') => {
    const target = items.find((g) => g.id === id)!;
    const sameCat = items.filter((g) => g.category === target.category);
    const idx = sameCat.findIndex((g) => g.id === id);
    const swapIdx = dir === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= sameCat.length) return items;

    const reordered = sameCat.map((g) => ({ ...g }));
    [reordered[idx], reordered[swapIdx]] = [reordered[swapIdx], reordered[idx]];
    const updated = new Map(reordered.map((g, order) => [g.id, { ...g, displayOrder: order }]));
    return items.map((g) => updated.get(g.id) || g).sort((a, b) => a.displayOrder - b.displayOrder);
  };

  const afterMove = move(groups, 2, 'up');
  const digitalTitles = afterMove.filter((g) => g.category === 'digital-art').map((g) => g.title);
  assert.deepEqual(digitalTitles, ['Illustrations and Other', 'Character Art']);
  // Other category untouched
  assert.equal(afterMove.find((g) => g.id === 3)?.displayOrder, 0);
});

test('portfolio_groups image normalization handles legacy strings and rich objects', () => {
  const rawImages = [
    '/legacy/img1.webp',
    { url: '/rich/img2.webp', description: 'Concept sketch', date: '2026-05-10' },
  ];
  const normalized = rawImages.map((img: any) =>
    typeof img === 'string' ? { url: img, description: '' } : img
  );

  assert.deepEqual(normalized, [
    { url: '/legacy/img1.webp', description: '' },
    { url: '/rich/img2.webp', description: 'Concept sketch', date: '2026-05-10' },
  ]);
});

// ── 7. Subtitle Parser Tests ──────────────────────────────────────────────────
test('subtitleParser parses WebVTT cues, detects Arabic RTL, and finds active cue', () => {
  assert.equal(parseTimestamp('00:01:02,500'), 62.5);
  assert.equal(isArabicText('مرحبا نايا'), true);
  assert.equal(isArabicText('Hello Naya'), false);

  const vtt = `WEBVTT

00:00:01.000 --> 00:00:03.000
Hello world

00:00:04.000 --> 00:00:06.000
مرحبا بكم`;

  const cues = parseSubtitles(vtt);
  assert.equal(cues.length, 2);
  assert.equal(getActiveCue(cues, 2.0)?.text, 'Hello world');
  assert.equal(getActiveCue(cues, 5.0)?.isRtl, true);
  assert.equal(getActiveCue(cues, 3.5), null);
});
