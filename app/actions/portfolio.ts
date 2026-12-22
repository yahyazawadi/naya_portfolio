'use server'

import { getRequestContext } from '@cloudflare/next-on-pages';
import { revalidatePath } from 'next/cache';

interface GalleryItem {
  url: string;
  description?: string;
  date?: string;
}

interface PortfolioGroupData {
  id?: number;
  category: string;
  title: string;
  description: string;
  date?: string;
  displayOrder?: number;
  coverImage: string;
  images: (string | GalleryItem)[];
}

export async function savePortfolioGroup(data: PortfolioGroupData) {
  try {
    const context = getRequestContext();
    const db = context?.env?.DB || (process.env as any).DB;
    
    if (!db) throw new Error("D1 Database binding 'DB' not found");
    
    const imagesJson = JSON.stringify(data.images);

    await db.prepare(
      `INSERT INTO portfolio_groups (category, title, description, date, display_order, cover_image, images) 
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(data.category, data.title, data.description, data.date || '', data.displayOrder || 0, data.coverImage, imagesJson)
    .run();
    
    console.log(`[Portfolio Action] Saved new group: ${data.title} in ${data.category}`);
    revalidatePath('/');
    revalidatePath(`/${data.category}`);
    return { success: true };
  } catch (err: any) {
    console.error("[Portfolio Action] Save Error:", err);
    return { error: `Database failure: ${err.message}` };
  }
}

export async function updatePortfolioGroup(id: number, data: Partial<PortfolioGroupData>) {
  try {
    const context = getRequestContext();
    const db = context?.env?.DB || (process.env as any).DB;
    
    if (!db) throw new Error("D1 Database binding 'DB' not found");
    
    const sets: string[] = [];
    const values: any[] = [];

    if (data.category) { sets.push("category = ?"); values.push(data.category); }
    if (data.title) { sets.push("title = ?"); values.push(data.title); }
    if (data.description !== undefined) { sets.push("description = ?"); values.push(data.description); }
    if (data.date !== undefined) { sets.push("date = ?"); values.push(data.date); }
    if (data.displayOrder !== undefined) { sets.push("display_order = ?"); values.push(data.displayOrder); }
    if (data.coverImage) { sets.push("cover_image = ?"); values.push(data.coverImage); }
    if (data.images) { sets.push("images = ?"); values.push(JSON.stringify(data.images)); }

    if (sets.length === 0) return { success: true };

    values.push(id);
    await db.prepare(
      `UPDATE portfolio_groups SET ${sets.join(", ")} WHERE id = ?`
    )
    .bind(...values)
    .run();

    console.log(`[Portfolio Action] Updated group ${id}`);
    revalidatePath('/');
    if (data.category) revalidatePath(`/${data.category}`);
    return { success: true };
  } catch (err: any) {
    console.error("[Portfolio Action] Update Error:", err);
    return { error: err.message };
  }
}

export async function deletePortfolioGroup(id: number, category?: string) {
  try {
    const context = getRequestContext();
    const db = context?.env?.DB || (process.env as any).DB;
    
    if (!db) throw new Error("D1 Database binding 'DB' not found");

    await db.prepare("DELETE FROM portfolio_groups WHERE id = ?").bind(id).run();
    
    console.log(`[Portfolio Action] Deleted group ${id}`);
    revalidatePath('/');
    if (category) revalidatePath(`/${category}`);
    return { success: true };
  } catch (err: any) {
    console.error("[Portfolio Action] Delete Error:", err);
    return { error: err.message };
  }
}

export async function getPortfolioGroups(category: string) {
  try {
    const context = getRequestContext();
    const db = context?.env?.DB || (process.env as any).DB;
    
    if (!db) {
      console.warn("D1 Database binding 'DB' not found during fetch");
      return [];
    }

    const { results } = await db.prepare(
      "SELECT * FROM portfolio_groups WHERE category = ? ORDER BY display_order ASC, created_at DESC"
    )
    .bind(category)
    .all();

    return results.map((row: any) => {
      let rawImages = JSON.parse(row.images as string);
      // Migration/Normalization: convert string[] to GalleryItem[]
      const normalizedImages = Array.isArray(rawImages) ? rawImages.map((img: any) => {
        if (typeof img === 'string') return { url: img, description: '' };
        return img;
      }) : [];

      return {
        ...row,
        date: row.date || '',
        displayOrder: row.display_order || 0,
        images: normalizedImages,
        coverImage: row.cover_image,
      };
    });
  } catch (err) {
    console.error("[Portfolio Action] Fetch Error:", err);
    return [];
  }
}

export async function getPortfolioGroupSummaries(category: string) {
  try {
    const context = getRequestContext();
    const db = context?.env?.DB || (process.env as any).DB;

    if (!db) {
      console.warn("D1 Database binding 'DB' not found during fetch");
      return [];
    }

    const { results } = await db.prepare(
      `SELECT id, category, title, description, date, display_order, cover_image,
              json_array_length(images) AS image_count
       FROM portfolio_groups
       WHERE category = ?
       ORDER BY display_order ASC, created_at DESC`
    )
    .bind(category)
    .all();

    return results.map((row: any) => ({
      id: String(row.id),
      category: row.category,
      title: row.title,
      description: row.description || '',
      date: row.date || '',
      displayOrder: row.display_order || 0,
      coverImage: row.cover_image,
      imageCount: Number(row.image_count || 0),
      images: [],
    }));
  } catch (err) {
    console.error("[Portfolio Action] Summary Fetch Error:", err);
    return [];
  }
}

export async function getPortfolioGroupImages(groupId: string | number) {
  try {
    const context = getRequestContext();
    const db = context?.env?.DB || (process.env as any).DB;

    if (!db) {
      console.warn("D1 Database binding 'DB' not found during group images fetch");
      return [];
    }

    const row = await db.prepare(
      "SELECT images FROM portfolio_groups WHERE id = ?"
    )
    .bind(Number(groupId))
    .first() as { images?: string } | null;

    if (!row?.images) return [];
    const rawImages = JSON.parse(row.images);
    return Array.isArray(rawImages)
      ? rawImages.map((img: any) => (typeof img === 'string' ? { url: img, description: '' } : img))
      : [];
  } catch (err) {
    console.error("[Portfolio Action] Group Images Fetch Error:", err);
    return [];
  }
}

export async function moveImageBetweenGroups(
  fromGroupId: number,
  toGroupId: number,
  imageUrl: string
) {
  try {
    const context = getRequestContext();
    const db = context?.env?.DB || (process.env as any).DB;
    if (!db) throw new Error("D1 Database binding 'DB' not found");
    if (fromGroupId === toGroupId) return { error: 'Source and target groups must differ' };

    const fromRow = await db
      .prepare('SELECT category, images FROM portfolio_groups WHERE id = ?')
      .bind(fromGroupId)
      .first() as { category: string; images: string } | null;
    const toRow = await db
      .prepare('SELECT category, images FROM portfolio_groups WHERE id = ?')
      .bind(toGroupId)
      .first() as { category: string; images: string } | null;

    if (!fromRow || !toRow) return { error: 'Group not found' };

    const parseImgs = (raw: string) => {
      const arr = JSON.parse(raw);
      return Array.isArray(arr)
        ? arr.map((img: any) => (typeof img === 'string' ? { url: img, description: '' } : img))
        : [];
    };

    const fromImages = parseImgs(fromRow.images);
    const toImages = parseImgs(toRow.images);

    const idx = fromImages.findIndex((img: any) => img.url === imageUrl);
    if (idx === -1) return { error: 'Image not found in source group' };

    const [moved] = fromImages.splice(idx, 1);
    toImages.unshift(moved);

    await db
      .prepare('UPDATE portfolio_groups SET images = ? WHERE id = ?')
      .bind(JSON.stringify(fromImages), fromGroupId)
      .run();
    await db
      .prepare('UPDATE portfolio_groups SET images = ? WHERE id = ?')
      .bind(JSON.stringify(toImages), toGroupId)
      .run();

    revalidatePath(`/${fromRow.category}`);
    revalidatePath(`/${toRow.category}`);
    return { success: true };
  } catch (err: any) {
    console.error('[Portfolio Action] Move Image Error:', err);
    return { error: err.message };
  }
}

export async function getAllPortfolioGroups() {
  try {
    const context = getRequestContext();
    const db = context?.env?.DB || (process.env as any).DB;
    
    if (!db) {
      console.warn("D1 Database binding 'DB' not found during fetch all");
      return [];
    }

    const { results } = await db.prepare(
      "SELECT * FROM portfolio_groups ORDER BY display_order ASC, created_at DESC"
    )
    .all();

    return results.map((row: any) => {
      let rawImages = JSON.parse(row.images as string);
      const normalizedImages = Array.isArray(rawImages) ? rawImages.map((img: any) => {
        if (typeof img === 'string') return { url: img, description: '' };
        return img;
      }) : [];

      return {
        ...row,
        date: row.date || '',
        displayOrder: row.display_order || 0,
        images: normalizedImages,
        coverImage: row.cover_image,
      };
    });
  } catch (err) {
    console.error("[Portfolio Action] Fetch All Error:", err);
    return [];
  }
}
