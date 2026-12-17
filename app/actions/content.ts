'use server'

import { getRequestContext } from '@cloudflare/next-on-pages';
import { revalidatePath } from 'next/cache';
import { DEFAULT_SITE_CONTENT, type SiteContentData } from '../../lib/siteContentDefaults';

function getDb() {
  try {
    const context = getRequestContext();
    return context?.env?.DB || (process.env as any).DB || null;
  } catch {
    return (process.env as any).DB || null;
  }
}

async function ensureTable(db: any) {
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS site_content (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`
  ).run();
}

export async function getSiteContent(): Promise<SiteContentData> {
  try {
    const db = getDb();
    if (!db) return DEFAULT_SITE_CONTENT;

    await ensureTable(db);
    const row = await db
      .prepare('SELECT value FROM site_content WHERE key = ?')
      .bind('main')
      .first();

    if (!row || !row.value) return DEFAULT_SITE_CONTENT;

    const parsed = JSON.parse(row.value as string) as Partial<SiteContentData>;
    return {
      ...DEFAULT_SITE_CONTENT,
      ...parsed,
      categories:
        Array.isArray(parsed.categories) && parsed.categories.length > 0
          ? parsed.categories
          : DEFAULT_SITE_CONTENT.categories,
    };
  } catch (err) {
    console.error('[Content Action] Fetch Error:', err);
    return DEFAULT_SITE_CONTENT;
  }
}

export async function saveSiteContent(data: SiteContentData) {
  try {
    const db = getDb();
    if (!db) throw new Error("D1 Database binding 'DB' not found");

    await ensureTable(db);
    const json = JSON.stringify(data);

    await db
      .prepare(
        `INSERT INTO site_content (key, value, updated_at)
         VALUES ('main', ?, CURRENT_TIMESTAMP)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`
      )
      .bind(json)
      .run();

    revalidatePath('/');
    revalidatePath('/digital-art');
    revalidatePath('/traditional-art');
    revalidatePath('/graphic-design');
    revalidatePath('/animation');
    return { success: true };
  } catch (err: any) {
    console.error('[Content Action] Save Error:', err);
    return { error: `Database failure: ${err.message}` };
  }
}

