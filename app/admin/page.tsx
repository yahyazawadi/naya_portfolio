'use client';

export const runtime = 'edge';

import { useState, useEffect, useMemo } from 'react';
import { Upload, Image as ImageIcon, Loader2, CheckCircle2, AlertCircle, ChevronLeft, Edit, Trash2, Settings2, PlusCircle, X, RefreshCw, GripVertical, Calendar, FileText, Save, ArrowUp, ArrowDown } from 'lucide-react';
import Link from 'next/link';
import { uploadImage } from '../actions/upload';
import { savePortfolioGroup, getAllPortfolioGroups, deletePortfolioGroup, updatePortfolioGroup, moveImageBetweenGroups } from '../actions/portfolio';
import { getSiteContent, saveSiteContent } from '../actions/content';
import { DEFAULT_SITE_CONTENT, type SiteContentData } from '../../lib/siteContentDefaults';
import { logout } from '../actions/auth';
import SmartImage from '@/components/SmartImage';
import DarkDatePicker from '@/components/DarkDatePicker';
import CustomVideoPlayer from '@/components/CustomVideoPlayer';

const categories = [
  { id: 'digital-art', label: 'Digital art & Illustrations' },
  { id: 'traditional-art', label: 'Traditional art & Crafts' },
  { id: 'graphic-design', label: 'Graphic Design' },
  { id: 'animation', label: 'Animation & Motion Graphic' },
];

const isVideo = (src: string) => {
  const videoExtensions = ['.mp4', '.webm', '.ogg', '.mov'];
  return typeof src === 'string' && videoExtensions.some(ext => src.toLowerCase().endsWith(ext));
};

const cleanVideoUrl = (url: string) => {
  if (url && url.includes('?poster=')) {
    return url.split('?poster=')[0];
  }
  return url;
};

const extractPosterUrl = (url: string) => {
  if (url && url.includes('?poster=')) {
    try {
      return decodeURIComponent(url.split('?poster=')[1].split('&')[0]);
    } catch {}
  }
  return undefined;
};

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState<'upload' | 'manage' | 'content'>('upload');
  const [manageFilter, setManageFilter] = useState<string>('all');
  const [existingItems, setExistingItems] = useState<any[]>([]);
  const [isLoadingItems, setIsLoadingItems] = useState(false);

  // Site Content State
  const [siteContent, setSiteContent] = useState<SiteContentData>(DEFAULT_SITE_CONTENT);
  const [isLoadingContent, setIsLoadingContent] = useState(false);
  const [isSavingContent, setIsSavingContent] = useState(false);

  // Form State
  const [editingId, setEditingId] = useState<number | null>(null);
  const [category, setCategory] = useState(categories[0].id);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState('');
  const [displayOrder, setDisplayOrder] = useState<number>(0);
  const [thumbnail, setThumbnail] = useState<File | null>(null);
  const [coverThumbnail, setCoverThumbnail] = useState<File | null>(null);
  const [coverThumbnailUrl, setCoverThumbnailUrl] = useState<string>('');
  const [existingCoverImage, setExistingCoverImage] = useState<string>('');
  const [gallery, setGallery] = useState<{ 
    url?: string; 
    file?: File; 
    description: string; 
    date?: string; 
    id: string;
    thumbnailFile?: File | null;
    thumbnailUrl?: string;
  }[]>([]);
  
  const [isUploading, setIsUploading] = useState(false);
  const [status, setStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [progress, setProgress] = useState(0);

  // Prefetch both portfolio items and site content once on mount for instant tab switching
  useEffect(() => {
    fetchItems();
    fetchSiteContent();
  }, []);

  const fetchSiteContent = async () => {
    setIsLoadingContent(true);
    try {
      const data = await getSiteContent();
      setSiteContent(data);
    } catch (e: any) {
      setStatus({ type: 'error', message: "Failed to load site text: " + e.message });
    } finally {
      setIsLoadingContent(false);
    }
  };

  const handleMoveGroup = async (item: any, direction: 'up' | 'down') => {
    const sameCat = existingItems.filter((g) => g.category === item.category);
    const idx = sameCat.findIndex((g) => g.id === item.id);
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= sameCat.length) return;

    const reordered = [...sameCat].map((g) => ({ ...g }));
    [reordered[idx], reordered[targetIdx]] = [reordered[targetIdx], reordered[idx]];
    const updatedWithOrder = reordered.map((g, order) => ({ ...g, displayOrder: order }));

    // Optimistic instant UI swap
    const previousItems = existingItems;
    const orderMap = new Map(updatedWithOrder.map((g) => [g.id, g]));
    setExistingItems((prev) => {
      const next = prev.map((g) => orderMap.get(g.id) || g);
      return next.sort((a, b) => {
        if (a.category === b.category && a.category === item.category) {
          return (a.displayOrder ?? 0) - (b.displayOrder ?? 0);
        }
        return 0;
      });
    });

    try {
      await Promise.all(
        updatedWithOrder.map((g) =>
          updatePortfolioGroup(g.id, { category: g.category, displayOrder: g.displayOrder })
        )
      );
      setStatus({ type: 'success', message: `Updated section order in ${item.category}` });
    } catch (e: any) {
      setExistingItems(previousItems);
      setStatus({ type: 'error', message: e.message || 'Failed to reorder section' });
    }
  };

  const handleMoveSectionCategory = async (item: any, newCategory: string) => {
    if (!newCategory || newCategory === item.category) return;
    const prev = existingItems;
    setExistingItems((items) => items.map((g) => (g.id === item.id ? { ...g, category: newCategory } : g)));
    try {
      const res = await updatePortfolioGroup(item.id, { category: newCategory });
      if ((res as any)?.error) throw new Error((res as any).error);
      setStatus({ type: 'success', message: `Moved "${item.title}" to ${newCategory}` });
      await fetchItems();
    } catch (e: any) {
      setExistingItems(prev);
      setStatus({ type: 'error', message: e.message || 'Failed to move section' });
    }
  };

  const handleMoveImageToGroup = async (galleryItem: any, targetGroupId: number) => {
    if (!editingId || !galleryItem.url || !targetGroupId || targetGroupId === editingId) return;
    try {
      const res = await moveImageBetweenGroups(editingId, targetGroupId, galleryItem.url);
      if ((res as any)?.error) throw new Error((res as any).error);
      setGallery((prev) => prev.filter((img) => img.id !== galleryItem.id));
      const target = existingItems.find((g) => g.id === targetGroupId);
      setStatus({ type: 'success', message: `Moved item to "${target?.title || targetGroupId}"` });
      await fetchItems();
    } catch (e: any) {
      setStatus({ type: 'error', message: e.message || 'Failed to move image' });
    }
  };

  const handleUploadCategoryCardImage = async (idx: number, file: File) => {
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/upload', { method: 'POST', body: formData });
      if (!res.ok) throw new Error('Upload failed');
      const { url } = (await res.json()) as { url: string };
      setSiteContent((prev) => ({
        ...prev,
        categories: prev.categories.map((c, i) => (i === idx ? { ...c, src: url } : c)),
      }));
      setStatus({ type: 'success', message: 'Uploaded category card image (click Save Home & About to publish)' });
    } catch (e: any) {
      setStatus({ type: 'error', message: e.message || 'Failed to upload category image' });
    }
  };

  const handleSaveContent = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingContent(true);
    setStatus(null);
    try {
      const res = await saveSiteContent(siteContent);
      if (res.error) throw new Error(res.error);
      setStatus({ type: 'success', message: 'Site text & bio updated successfully!' });
    } catch (e: any) {
      setStatus({ type: 'error', message: e.message || 'Failed to save site text' });
    } finally {
      setIsSavingContent(false);
    }
  };

  const fetchItems = async () => {
    console.log("Admin: Fetching items...");
    setIsLoadingItems(true);
    try {
      const items = await getAllPortfolioGroups();
      console.log("Admin: Items fetched successfully:", items?.length || 0);
      setExistingItems(items || []);
    } catch (e: any) {
      console.error("Admin: Fetch items error:", e);
      setStatus({ type: 'error', message: "Failed to load items: " + e.message });
    } finally {
      setIsLoadingItems(false);
    }
  };

  const generateVideoThumbnail = async (file: File): Promise<{ file: File; previewUrl: string } | null> => {
    const videoUrl = URL.createObjectURL(file);
    try {
      const result = await new Promise<{ file: File; previewUrl: string } | null>((resolve) => {
        const video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;
        video.preload = 'auto';
        let settled = false;

        const finish = (val: { file: File; previewUrl: string } | null) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(val);
        };

        const timer = setTimeout(() => finish(null), 8000);

        video.onerror = () => finish(null);

        video.onloadedmetadata = () => {
          const targetTime = Math.min(1, Math.max(0.1, (video.duration || 1) * 0.1));
          try {
            video.currentTime = Number.isFinite(targetTime) ? targetTime : 0.1;
          } catch {
            finish(null);
          }
        };

        video.onseeked = () => {
          try {
            const width = video.videoWidth || 0;
            const height = video.videoHeight || 0;
            if (!width || !height) {
              finish(null);
              return;
            }
            const maxW = 1280;
            const scale = width > maxW ? maxW / width : 1;
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(width * scale);
            canvas.height = Math.round(height * scale);
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              finish(null);
              return;
            }
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            canvas.toBlob(
              (blob) => {
                if (!blob) {
                  finish(null);
                  return;
                }
                const baseName = file.name.replace(/\.[^.]+$/, '') || 'video';
                const posterFile = new File([blob], `${baseName}-poster.webp`, { type: 'image/webp' });
                const previewUrl = URL.createObjectURL(blob);
                finish({ file: posterFile, previewUrl });
              },
              'image/webp',
              0.85
            );
          } catch {
            finish(null);
          }
        };

        video.src = videoUrl;
      });
      return result;
    } finally {
      URL.revokeObjectURL(videoUrl);
    }
  };

  const handleThumbnailChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setThumbnail(file);
      if (file.type.startsWith('video/')) {
        const auto = await generateVideoThumbnail(file);
        if (auto) {
          setCoverThumbnail(auto.file);
          setCoverThumbnailUrl(auto.previewUrl);
        }
      }
    }
  };



  const updateImageThumbnail = (id: string, file: File) => {
    const previewUrl = URL.createObjectURL(file);
    setGallery(prev => prev.map(item => item.id === id ? { ...item, thumbnailFile: file, thumbnailUrl: previewUrl } : item));
  };

  const handleEdit = (item: any) => {
    setEditingId(item.id);
    setTitle(item.title);
    setDescription(item.description);
    setCategory(item.category);
    setDate(item.date || '');
    setDisplayOrder(item.displayOrder || 0);

    let coverUrl = item.coverImage;
    let coverPosterUrl = '';
    if (coverUrl && coverUrl.includes('?poster=')) {
      const parts = coverUrl.split('?poster=');
      coverUrl = parts[0];
      coverPosterUrl = decodeURIComponent(parts[1].split('&')[0]);
    }
    setExistingCoverImage(coverUrl);
    setCoverThumbnailUrl(coverPosterUrl);
    setCoverThumbnail(null);

    setGallery((item.images || []).map((img: any, idx: number) => {
      const imgUrl = typeof img === 'string' ? img : img.url;
      let mainUrl = imgUrl;
      let posterUrl = '';
      if (imgUrl && imgUrl.includes('?poster=')) {
        const parts = imgUrl.split('?poster=');
        mainUrl = parts[0];
        posterUrl = decodeURIComponent(parts[1].split('&')[0]);
      }
      return {
        url: mainUrl,
        thumbnailUrl: posterUrl,
        description: typeof img === 'string' ? '' : (img.description || ''),
        date: typeof img === 'string' ? '' : (img.date || ''),
        id: `existing-${idx}-${Date.now()}`
      };
    }));
    setThumbnail(null);
    setActiveTab('upload');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (item: any) => {
    if (!confirm(`Are you sure you want to delete "${item.title}"?`)) return;
    
    const id = item.id;
    // Optimistic UI update
    const previousItems = [...existingItems];
    setExistingItems(prev => prev.filter(i => i.id !== id));
    
    try {
      const res = await deletePortfolioGroup(Number(id), item.category); 
      if (res.error) {
        throw new Error(res.error);
      }
    } catch (err: any) {
      alert('Delete failed: ' + err.message);
      setExistingItems(previousItems); // Rollback
    }
  };

  const handleImageConverted = (oldUrl: string, newUrl: string) => {
    // Update local state to reflect the change immediately
    setExistingItems(prev => prev.map(item => {
      let updated = false;
      let newCover = item.coverImage;
      let newImages = [...(item.images || [])];

      const cleanOld = cleanVideoUrl(oldUrl);
      const cleanNew = cleanVideoUrl(newUrl);

      if (cleanVideoUrl(item.coverImage) === cleanOld) {
        const posterPart = item.coverImage.includes('?poster=') ? '?poster=' + item.coverImage.split('?poster=')[1] : '';
        newCover = cleanNew + posterPart;
        updated = true;
      }

      newImages = newImages.map(img => {
        const url = typeof img === 'string' ? img : img.url;
        if (cleanVideoUrl(url) === cleanOld) {
          updated = true;
          const posterPart = url.includes('?poster=') ? '?poster=' + url.split('?poster=')[1] : '';
          const finalUrl = cleanNew + posterPart;
          return typeof img === 'string' ? finalUrl : { ...img, url: finalUrl };
        }
        return img;
      });

      if (updated) {
        return { ...item, coverImage: newCover, images: newImages };
      }
      return item;
    }));

    const cleanOld = cleanVideoUrl(oldUrl);
    const cleanNew = cleanVideoUrl(newUrl);

    if (cleanVideoUrl(existingCoverImage) === cleanOld) {
      const posterPart = existingCoverImage.includes('?poster=') ? '?poster=' + existingCoverImage.split('?poster=')[1] : '';
      setExistingCoverImage(cleanNew + posterPart);
    }
    setGallery(prev => prev.map(item => {
      if (cleanVideoUrl(item.url || '') === cleanOld) {
        const posterPart = item.url && item.url.includes('?poster=') ? '?poster=' + item.url.split('?poster=')[1] : '';
        return { ...item, url: cleanNew + posterPart };
      }
      return item;
    }));
  };

  const removeImage = (id: string) => {
    setGallery(prev => prev.filter(item => item.id !== id));
  };

  const updateImageDescription = (id: string, description: string) => {
    setGallery(prev => prev.map(item => item.id === id ? { ...item, description } : item));
  };

  const updateImageDate = (id: string, date: string) => {
    setGallery(prev => prev.map(item => item.id === id ? { ...item, date } : item));
  };

  const [draggedItemIndex, setDraggedItemIndex] = useState<number | null>(null);

  const handleDragStart = (index: number) => {
    setDraggedItemIndex(index);
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedItemIndex === null || draggedItemIndex === index) return;
    
    const newGallery = [...gallery];
    const item = newGallery[draggedItemIndex];
    newGallery.splice(draggedItemIndex, 1);
    newGallery.splice(index, 0, item);
    setDraggedItemIndex(index);
    setGallery(newGallery);
  };

  const handleDragEnd = () => {
    setDraggedItemIndex(null);
  };

  const moveGalleryItem = (index: number, direction: 'up' | 'down' | 'top') => {
    setGallery((prev) => {
      if (index < 0 || index >= prev.length) return prev;
      const targetIndex =
        direction === 'top' ? 0 : direction === 'up' ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= prev.length || targetIndex === index) {
        return prev;
      }
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(targetIndex, 0, item);
      return next;
    });
  };

  const handleGalleryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const newFiles = Array.from(e.target.files).map(file => ({
        file,
        description: '',
        date: '',
        id: `new-${Math.random()}-${Date.now()}`
      }));
      setGallery(prev => [...newFiles, ...prev]);
      e.target.value = '';

      // Auto-generate WebP thumbnails in the background for newly added videos
      newFiles.forEach((entry) => {
        if (!entry.file || !entry.file.type.startsWith('video/')) return;
        generateVideoThumbnail(entry.file).then((auto) => {
          if (!auto) return;
          setGallery((prev) =>
            prev.map((item) =>
              item.id === entry.id && !item.thumbnailFile
                ? { ...item, thumbnailFile: auto.file, thumbnailUrl: auto.previewUrl }
                : item
            )
          );
        });
      });
    }
  };

  const [isBulkConverting, setIsBulkConverting] = useState(false);

  const handleBulkConvert = async () => {
    const allItems = [
      { id: 'Cover Image', url: existingCoverImage },
      ...gallery.map((item, i) => ({ id: `Gallery Item ${i + 1}`, url: item.url }))
    ].filter(item => item.url && !item.url.startsWith('data:')) as { id: string, url: string }[];

    const needsOptimization = allItems.filter(item => {
      const url = item.url.toLowerCase();
      if (isVideo(url)) return false; // Never re-encode videos with captureStream/MediaRecorder
      return !url.endsWith('.webp');
    });

    if (needsOptimization.length === 0) {
      setStatus({ type: 'success', message: '✨ All media in this collection is already optimized!' });
      setTimeout(() => setStatus(null), 3000);
      return;
    }

    if (!confirm(`Found ${needsOptimization.length} images to optimize. This will replace them with WebP versions and delete the originals. Continue?`)) return;
    
    setIsBulkConverting(true);
    const results = { success: 0, failed: 0, skipped: 0, errors: [] as string[] };
    
    try {
      for (const item of needsOptimization) {
        const url = item.url;
        
        setStatus({ 
          type: 'success', 
          message: `🔄 [${results.success + results.failed + 1}/${needsOptimization.length}] Processing ${item.id}...` 
        });
        
        try {
          const response = await fetch(`/api/proxy?url=${encodeURIComponent(url)}`);
          if (!response.ok) throw new Error(`Fetch failed (Proxy Error)`);
          const blob = await response.blob();

          const finalBlob = await new Promise<Blob>((resolve, reject) => {
            const img = new (window as any).Image();
            img.crossOrigin = "anonymous";
            const objectUrl = URL.createObjectURL(blob);
            img.onload = () => {
              const canvas = document.createElement('canvas');
              canvas.width = img.width;
              canvas.height = img.height;
              const ctx = canvas.getContext('2d');
              if (!ctx) { reject(new Error('Canvas Context Error')); return; }
              ctx.drawImage(img, 0, 0);
              canvas.toBlob(b => {
                if (b) resolve(b);
                else reject(new Error('WebP Compression Failed'));
                URL.revokeObjectURL(objectUrl);
              }, 'image/webp', 0.9);
            };
            img.onerror = () => {
              URL.revokeObjectURL(objectUrl);
              reject(new Error('Image processing failed'));
            };
            img.src = objectUrl;
          });

          // 3. Upload
          const formData = new FormData();
          const fileName = url.split('/').pop()?.split('?')[0] || 'media';
          const baseName = fileName.substring(0, fileName.lastIndexOf('.')) || fileName;
          formData.append('file', new File([finalBlob], `${baseName}.webp`, { type: 'image/webp' }));

          const uploadFetch = await fetch('/api/upload', { method: 'POST', body: formData });
          if (!uploadFetch.ok) throw new Error('Cloud Upload Failed');
          const { url: newUrl } = await uploadFetch.json() as { url: string };

          // 4. Replace in DB & R2 Cleanup
          const replaceFetch = await fetch('/api/image/replace', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ oldUrl: url, newUrl }),
          });
          
          if (!replaceFetch.ok) {
            const errorData = await replaceFetch.json() as any;
            throw new Error(`Database Sync Failed: ${errorData.error || replaceFetch.statusText}`);
          }

          handleImageConverted(url, newUrl);
          results.success++;
        } catch (err: any) {
          console.error(`Error processing ${item.id}:`, err);
          results.failed++;
          results.errors.push(`❌ ${item.id}: ${err.message}`);
        }
      }

      // Final Report
      const summary = `Optimization Finished: ${results.success} Success, ${results.failed} Failed.`;
      if (results.errors.length > 0) {
        setStatus({ 
          type: results.success > 0 ? 'success' : 'error', 
          message: `${summary}\n\n• ${results.errors.join('\n• ')}` 
        });
      } else {
        setStatus({ type: 'success', message: `✅ ${summary}` });
        setTimeout(() => setStatus(null), 5000);
      }
    } catch (err: any) {
      setStatus({ type: 'error', message: `Critical Failure: ${err.message}` });
    } finally {
      setIsBulkConverting(false);
    }
  };

  const unconvertedCount = useMemo(() => {
    const allUrls = [
      existingCoverImage,
      ...gallery.map(item => item.url).filter(Boolean)
    ].filter(url => url && typeof url === 'string' && !url.startsWith('data:')) as string[];

    return allUrls.filter(url => {
      const u = url.toLowerCase();
      if (isVideo(u)) return false;
      return !u.endsWith('.webp');
    }).length;
  }, [existingCoverImage, gallery]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isUploading || isBulkConverting) return;

    // Validation for new collections
    if (!editingId && (!thumbnail || gallery.length === 0 || !title)) {
      setStatus({ type: 'error', message: 'Please provide a title, cover image, and at least one gallery item.' });
      return;
    }
    
    setIsUploading(true);
    setProgress(0);
    setStatus(null);

    try {
      const optimizeFile = async (file: File, label: string): Promise<File> => {
        const isVid = file.type.startsWith('video/');
        const baseName = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
        
        if (isVid) {
          // Keep original video intact (MP4/WebM/MOV) with audio tracks preserved!
          setStatus({ type: 'success', message: `🎬 Preparing video ${label}...` });
          return file;
        } else {
          setStatus({ type: 'success', message: `🖼️ Optimizing ${label}...` });
          const blob = await new Promise<Blob>((resolve, reject) => {
            const url = URL.createObjectURL(file);
            const img = new (window as any).Image();
            img.onload = () => {
              const canvas = document.createElement('canvas');
              canvas.width = img.width;
              canvas.height = img.height;
              const ctx = canvas.getContext('2d');
              if (!ctx) return reject(new Error('Canvas context error'));
              ctx.drawImage(img, 0, 0);
              canvas.toBlob(b => {
                URL.revokeObjectURL(url);
                if (b) resolve(b);
                else reject(new Error('WebP conversion failed'));
              }, 'image/webp', 0.9);
            };
            img.onerror = () => {
              URL.revokeObjectURL(url);
              reject(new Error('Image processing failed'));
            };
            img.src = url;
          });
          return new File([blob], `${baseName}.webp`, { type: 'image/webp' });
        }
      };

      let finalCoverImage = existingCoverImage;
      const finalGallery: { url: string; description: string; date: string }[] = [];

      if (thumbnail) {
        const optimized = await optimizeFile(thumbnail, 'Cover Image');
        const formData = new FormData();
        formData.append('file', optimized);
        const res = await fetch('/api/upload', { method: 'POST', body: formData });
        if (!res.ok) throw new Error('Cover upload failed');
        const data = await res.json() as { url: string };
        finalCoverImage = data.url;
        setProgress(10);
      }

      // Add cover poster query param if it is a video
      if (isVideo(finalCoverImage)) {
        let posterUrlToSave = '';
        if (coverThumbnail) {
          const optimizedPoster = await optimizeFile(coverThumbnail, 'Cover Thumbnail');
          const formData = new FormData();
          formData.append('file', optimizedPoster);
          const res = await fetch('/api/upload', { method: 'POST', body: formData });
          if (!res.ok) throw new Error('Cover thumbnail upload failed');
          const data = await res.json() as { url: string };
          posterUrlToSave = data.url;
        } else if (coverThumbnailUrl) {
          posterUrlToSave = coverThumbnailUrl;
        }
        if (posterUrlToSave) {
          finalCoverImage = `${cleanVideoUrl(finalCoverImage)}?poster=${encodeURIComponent(posterUrlToSave)}`;
        }
      }

      if (gallery.length > 0) {
        for (let i = 0; i < gallery.length; i++) {
          const item = gallery[i];
          let url = item.url || '';

          if (item.file) {
            const optimized = await optimizeFile(item.file, `Gallery ${i + 1}`);
            const formData = new FormData();
            formData.append('file', optimized);
            const res = await fetch('/api/upload', { method: 'POST', body: formData });
            if (!res.ok) throw new Error(`Gallery upload ${i + 1} failed`);
            const data = await res.json() as { url: string };
            url = data.url;
          }

          // Handle gallery item thumbnail if it is a video
          if (isVideo(url) || (item.file && item.file.type.startsWith('video/'))) {
            let itemPosterUrl = '';
            if (item.thumbnailFile) {
              const optimizedPoster = await optimizeFile(item.thumbnailFile, `Gallery ${i + 1} Thumbnail`);
              const formData = new FormData();
              formData.append('file', optimizedPoster);
              const res = await fetch('/api/upload', { method: 'POST', body: formData });
              if (!res.ok) throw new Error(`Gallery item ${i + 1} thumbnail upload failed`);
              const data = await res.json() as { url: string };
              itemPosterUrl = data.url;
            } else if (item.thumbnailUrl) {
              itemPosterUrl = item.thumbnailUrl;
            }
            if (itemPosterUrl) {
              url = `${cleanVideoUrl(url)}?poster=${encodeURIComponent(itemPosterUrl)}`;
            }
          }

          finalGallery.push({ url, description: item.description, date: item.date || '' });
          setProgress(10 + Math.floor(((i + 1) / gallery.length) * 80));
        }
      }

      const portfolioData = { 
        title, 
        description, 
        category, 
        date,
        displayOrder,
        coverImage: finalCoverImage, 
        images: finalGallery 
      };
      const res = editingId 
        ? await updatePortfolioGroup(editingId, portfolioData)
        : await savePortfolioGroup(portfolioData);

      if (res?.error) throw new Error(res.error);
      
      setStatus({ type: 'success', message: `✨ Collection ${editingId ? 'updated' : 'created'} and fully optimized!` });
      setProgress(100);

      if (!editingId) {
        setTitle(''); setDescription(''); setDate(''); setDisplayOrder(0); setThumbnail(null); setCoverThumbnail(null); setCoverThumbnailUrl(''); setGallery([]);
      }
      setExistingItems(await getAllPortfolioGroups());
      if (editingId) setTimeout(() => { setEditingId(null); setActiveTab('manage'); }, 2000);

    } catch (err: any) {
      console.error(err);
      setStatus({ type: 'error', message: err.message || 'Operation failed' });
    } finally {
      setIsUploading(false);
    }
  };

  const handleAddNew = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setDate('');
    setDisplayOrder(0);
    setCategory('digital-art');
    setThumbnail(null);
    setCoverThumbnail(null);
    setCoverThumbnailUrl('');
    setExistingCoverImage('');
    setGallery([]);
    setStatus(null);
    setActiveTab('upload');
  };

  const clearForm = () => {
    setTitle('');
    setDescription('');
    setDate('');
    setDisplayOrder(0);
    setThumbnail(null);
    setCoverThumbnail(null);
    setCoverThumbnailUrl('');
    setGallery([]);
    setEditingId(null);
  };

  return (
    <div className="min-h-screen bg-[#051C30] text-white pt-24 pb-12 px-6 md:pt-32 md:px-12 lg:pt-40 lg:px-20 font-sans">
      <div className="max-w-6xl mx-auto">
        
        {/* Navigation & Tabs */}
        <div className="flex flex-col md:flex-row md:items-center justify-between mb-12 gap-8">
          <div>
            <div className="flex items-center gap-6 mb-4">
              <Link href="/" className="flex items-center gap-2 text-[#48ABBF] hover:text-white transition-colors no-underline">
                <ChevronLeft size={20} />
                Back to Portfolio
              </Link>
              <button 
                onClick={() => logout()}
                className="text-red-400/80 hover:text-red-400 text-sm transition-colors flex items-center gap-2"
              >
                Logout
              </button>
            </div>
            <h1 className="text-4xl md:text-5xl font-bold bg-gradient-to-r from-white to-[#48ABBF] bg-clip-text text-transparent">
              Admin Portal
            </h1>
          </div>
        </div>

        {/* Tab Navigation Row */}
        <div className="flex justify-center mb-16 relative z-[9999]">
          <div className="flex p-1.5 bg-[#0F314D] rounded-2xl border border-white/10 shadow-2xl backdrop-blur-md">
            <button 
              onClick={() => {
                handleAddNew();
              }}
              className={`flex items-center gap-3 px-8 py-4 rounded-xl font-bold text-sm uppercase tracking-widest touch-manipulation relative z-[9999] ${(activeTab === 'upload' && !editingId) ? 'bg-[#48ABBF] text-[#051C30] shadow-[0_0_20px_rgba(72,171,191,0.3)]' : 'text-white/40 hover:text-white hover:bg-white/5'}`}
            >
              <PlusCircle size={20} />
              Add New
            </button>
            <button 
              onClick={() => {
                setEditingId(null);
                setActiveTab('manage');
              }}
              className={`flex items-center gap-3 px-8 py-4 rounded-xl font-bold text-sm uppercase tracking-widest touch-manipulation relative z-[9999] ${activeTab === 'manage' ? 'bg-[#48ABBF] text-[#051C30] shadow-[0_0_20px_rgba(72,171,191,0.3)]' : 'text-white/40 hover:text-white hover:bg-white/5'}`}
            >
              {isLoadingItems ? <Loader2 className="animate-spin" size={20} /> : <Settings2 size={20} />}
              Manage
            </button>
            <button 
              onClick={() => {
                setEditingId(null);
                setActiveTab('content');
              }}
              className={`flex items-center gap-3 px-8 py-4 rounded-xl font-bold text-sm uppercase tracking-widest touch-manipulation relative z-[9999] ${activeTab === 'content' ? 'bg-[#48ABBF] text-[#051C30] shadow-[0_0_20px_rgba(72,171,191,0.3)]' : 'text-white/40 hover:text-white hover:bg-white/5'}`}
            >
              {isLoadingContent ? <Loader2 className="animate-spin" size={20} /> : <FileText size={20} />}
              Site Text &amp; Bio
            </button>
          </div>
        </div>
        
        {status && (
          <div className={`mb-8 p-6 rounded-3xl border flex items-center gap-4 animate-fadeIn backdrop-blur-xl ${status.type === 'success' ? 'bg-green-500/10 border-green-500/20 text-green-400' : 'bg-red-500/10 border-red-500/20 text-red-400'}`}>
            {status.type === 'success' ? <CheckCircle2 size={24} /> : <AlertCircle size={24} />}
            <div className="flex-1">
              <p className="font-bold text-lg">{status.message}</p>
              {progress > 0 && progress < 100 && (
                <div className="mt-3 h-1.5 bg-white/10 rounded-full overflow-hidden">
                  <div className="h-full bg-current transition-all duration-300" style={{ width: `${progress}%` }} />
                </div>
              )}
            </div>
            <button onClick={() => setStatus(null)} className="p-2 hover:bg-white/10 rounded-xl transition-colors">
              <X size={20} />
            </button>
          </div>
        )}

        {activeTab === 'upload' ? (
          <form onSubmit={handleSubmit} className="space-y-10 bg-[#0F314D]/40 p-8 md:p-12 rounded-3xl border border-white/5 backdrop-blur-xl shadow-2xl animate-fadeIn">
            <h2 className="text-2xl font-bold text-[#48ABBF] flex items-center gap-3">
              {editingId ? <Edit /> : <PlusCircle />}
              {editingId ? `Editing: ${title}` : 'Create New Collection'}
            </h2>
            
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
              {/* Category & Info */}
              <div className="space-y-8">
                <div className="space-y-3">
                  <label className="text-sm font-semibold tracking-wider text-[#48ABBF] uppercase">Category</label>
                  <select 
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full bg-[#051C30]/50 border border-white/10 rounded-xl px-5 py-4 focus:outline-none focus:border-[#48ABBF] transition-all appearance-none cursor-pointer"
                  >
                    {categories.map(cat => (
                      <option key={cat.id} value={cat.id}>{cat.label}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-3">
                  <label className="text-sm font-semibold tracking-wider text-[#48ABBF] uppercase">Collection Title</label>
                  <input 
                    type="text" 
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Traditional Oil Paintings"
                    className="w-full bg-[#051C30]/50 border border-white/10 rounded-xl px-5 py-4 focus:outline-none focus:border-[#48ABBF] transition-all"
                  />
                </div>

                <div className="space-y-3">
                  <label className="text-sm font-semibold tracking-wider text-[#48ABBF] uppercase">Description</label>
                  <textarea 
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe this collection..."
                    className="w-full bg-[#051C30]/50 border border-white/10 rounded-xl px-5 py-4 focus:outline-none focus:border-[#48ABBF] transition-all resize-none"
                  />
                </div>

                <div className="space-y-3">
                  <label className="text-sm font-semibold tracking-wider text-[#48ABBF] uppercase">Collection Date</label>
                  <div className="relative flex items-center">
                    <input 
                      type="text" 
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      placeholder="e.g. Summer 2024 or 20/05/2024"
                      className="w-full bg-[#051C30]/50 border border-white/10 rounded-xl px-5 py-4 pr-14 focus:outline-none focus:border-[#48ABBF] transition-all"
                    />
                    <div className="absolute right-3 flex items-center">
                      <DarkDatePicker value={date} onChange={setDate} />
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="text-sm font-semibold tracking-wider text-[#48ABBF] uppercase">Display Order</label>
                  <input 
                    type="number" 
                    value={displayOrder}
                    onChange={(e) => setDisplayOrder(Number(e.target.value))}
                    placeholder="0"
                    className="w-full bg-[#051C30]/50 border border-white/10 rounded-xl px-5 py-4 focus:outline-none focus:border-[#48ABBF] transition-all"
                  />
                  <p className="text-xs text-white/40 ml-1">Lower numbers appear first in the gallery.</p>
                </div>

                {/* --- Cover Image Section --- */}
                <div className="space-y-3">
                  <label className="text-sm font-semibold tracking-wider text-[#48ABBF] uppercase">Cover Image</label>
                  {editingId && existingCoverImage && !thumbnail && (
                    <div className="relative group w-full h-40 rounded-xl overflow-hidden mb-4 border border-white/10">
                      {isVideo(existingCoverImage) ? (
                        <CustomVideoPlayer 
                          src={cleanVideoUrl(existingCoverImage)} 
                          poster={extractPosterUrl(existingCoverImage)} 
                          className="w-full h-full object-cover" 
                          autoPlay 
                          loop 
                          muted 
                          playsInline 
                          controlsAlwaysHidden={true}
                        />
                      ) : (
                        <SmartImage 
                          src={existingCoverImage} 
                          className="w-full h-full object-cover" 
                          alt="" 
                          onConverted={(newUrl) => handleImageConverted(existingCoverImage, newUrl)}
                        />
                      )}
                      <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                         <label className="cursor-pointer bg-[#48ABBF] text-[#051C30] px-4 py-2 rounded-lg font-bold text-sm">
                           Change Asset
                           <input type="file" className="hidden" accept="image/*,video/*,image/heic,image/heif,video/quicktime,video/mp4,video/webm" onChange={handleThumbnailChange} />
                         </label>
                      </div>
                    </div>
                  )}
                  {(!editingId || thumbnail || !existingCoverImage) && (
                    <label className={`
                      relative flex flex-col items-center justify-center w-full h-40 
                      border-2 border-dashed rounded-2xl cursor-pointer transition-all
                      ${thumbnail ? 'border-[#48ABBF] bg-[#48ABBF]/5' : 'border-white/10 hover:border-white/20 hover:bg-white/5'}
                    `}>
                      <input type="file" className="hidden" accept="image/*,video/*,image/heic,image/heif,video/quicktime,video/mp4,video/webm" onChange={handleThumbnailChange} />
                      {thumbnail ? (
                        <span className="text-sm text-[#48ABBF] font-medium">{thumbnail.name}</span>
                      ) : (
                        <span className="text-sm text-white/40">Select cover asset (Image/Video)</span>
                      )}
                    </label>
                  )}
                  
                  {/* Video Poster Uploader */}
                  {((thumbnail && thumbnail.type.startsWith('video/')) || (!thumbnail && isVideo(existingCoverImage))) && (
                    <div className="mt-4 p-4 bg-[#051C30]/40 border border-white/10 rounded-2xl space-y-3">
                      <label className="text-xs font-semibold tracking-wider text-[#48ABBF] uppercase block">Video Poster (Auto-Generated / Replaceable)</label>
                      {(coverThumbnailUrl || coverThumbnail) && (
                        <div className="flex items-center gap-3">
                          <div className="relative w-16 h-16 rounded overflow-hidden border border-white/10 bg-black/30">
                            <img src={coverThumbnailUrl || (coverThumbnail ? URL.createObjectURL(coverThumbnail) : '')} className="w-full h-full object-cover" alt="" />
                          </div>
                          <div className="flex flex-col gap-1">
                            {coverThumbnail && (
                              <span className="text-[10px] text-white/50 truncate max-w-[160px]">{coverThumbnail.name}</span>
                            )}
                            <label className="cursor-pointer text-[10px] text-[#48ABBF] hover:text-white transition-colors font-bold">
                              Replace Poster
                              <input type="file" className="hidden" accept="image/*" onChange={(e) => {
                                if (e.target.files && e.target.files[0]) {
                                  const f = e.target.files[0];
                                  setCoverThumbnail(f);
                                  setCoverThumbnailUrl(URL.createObjectURL(f));
                                }
                              }} />
                            </label>
                          </div>
                        </div>
                      )}
                      {!coverThumbnailUrl && !coverThumbnail && (
                        <label className={`relative flex items-center justify-center h-12 border border-dashed rounded-xl cursor-pointer transition-all border-white/10 hover:border-white/20`}>
                          <input type="file" className="hidden" accept="image/*" onChange={(e) => {
                            if (e.target.files && e.target.files[0]) {
                              const f = e.target.files[0];
                              setCoverThumbnail(f);
                              setCoverThumbnailUrl(URL.createObjectURL(f));
                            }
                          }} />
                          <span className="text-xs text-white/40">Select Poster Image</span>
                        </label>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Gallery Section */}
              <div className="space-y-8">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-semibold tracking-wider text-[#48ABBF] uppercase">Gallery Collection</label>
                  <label className="cursor-pointer text-[#48ABBF] hover:text-white transition-colors text-xs font-bold flex items-center gap-2">
                    <PlusCircle size={14} />
                    Add More
                    <input type="file" multiple className="hidden" accept="image/*,video/*,image/heic,image/heif,video/quicktime,video/mp4,video/webm" onChange={handleGalleryChange} />
                  </label>
                </div>

                {/* Image Grid for Management */}
                <div className="flex flex-col gap-6 max-h-[700px] overflow-y-auto pr-4 custom-scrollbar">
                  {gallery.map((item, i) => {
                    const isVid = item.file ? item.file.type.startsWith('video/') : (item.url ? isVideo(item.url) : false);
                    
                    return (
                      <div 
                        key={item.id} 
                        draggable="true"
                        onDragStart={() => handleDragStart(i)}
                        onDragOver={(e) => handleDragOver(e, i)}
                        onDrop={(e) => {
                          e.preventDefault();
                          handleDragEnd();
                        }}
                        onDragEnd={handleDragEnd}
                        className={`relative bg-[#051C30]/40 border rounded-2xl p-4 group transition-all cursor-move active:scale-[0.98] active:rotate-1 ${draggedItemIndex === i ? 'opacity-20 border-[#48ABBF] bg-[#48ABBF]/10' : 'border-white/10 hover:border-[#48ABBF]/40'}`}
                      >
                        <div className="flex gap-4 md:gap-6 items-start">
                          <div
                            className="flex flex-col items-center gap-1.5 pt-1 shrink-0"
                            draggable="false"
                            onMouseDown={(e) => e.stopPropagation()}
                            onDragStart={(e) => e.stopPropagation()}
                          >
                            <span className="text-[10px] font-bold text-white/40 tabular-nums">
                              #{i + 1}
                            </span>
                            <button
                              type="button"
                              disabled={i === 0}
                              onClick={(e) => {
                                e.stopPropagation();
                                moveGalleryItem(i, 'up');
                              }}
                              className="p-1.5 rounded-lg bg-white/5 hover:bg-[#48ABBF]/20 text-white/70 hover:text-[#48ABBF] disabled:opacity-25 disabled:cursor-not-allowed transition-colors cursor-pointer"
                              title="Move up"
                              aria-label="Move item up"
                            >
                              <ArrowUp size={14} />
                            </button>
                            <GripVertical size={18} className="text-white/20 group-hover:text-[#48ABBF]/50 transition-colors" />
                            <button
                              type="button"
                              disabled={i === gallery.length - 1}
                              onClick={(e) => {
                                e.stopPropagation();
                                moveGalleryItem(i, 'down');
                              }}
                              className="p-1.5 rounded-lg bg-white/5 hover:bg-[#48ABBF]/20 text-white/70 hover:text-[#48ABBF] disabled:opacity-25 disabled:cursor-not-allowed transition-colors cursor-pointer"
                              title="Move down"
                              aria-label="Move item down"
                            >
                              <ArrowDown size={14} />
                            </button>
                            {i > 0 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  moveGalleryItem(i, 'top');
                                }}
                                className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-[#48ABBF]/20 text-[9px] font-bold uppercase tracking-wider text-white/50 hover:text-[#48ABBF] transition-colors cursor-pointer"
                                title="Move to top"
                                aria-label="Move item to top"
                              >
                                Top
                              </button>
                            )}
                          </div>
                          {/* Asset Preview */}
                          <div className="relative w-32 h-32 flex-shrink-0 rounded-xl overflow-hidden border border-white/10 bg-black/20">
                            {item.url ? (
                              isVid ? (
                                <CustomVideoPlayer 
                                  src={cleanVideoUrl(item.url)} 
                                  poster={item.thumbnailUrl || extractPosterUrl(item.url)} 
                                  className="w-full h-full object-cover" 
                                  autoPlay 
                                  loop 
                                  muted 
                                  playsInline 
                                  controlsAlwaysHidden={true}
                                />
                              ) : (
                                <SmartImage 
                                  src={item.url} 
                                  className="w-full h-full object-cover" 
                                  alt="" 
                                  onConverted={(newUrl) => handleImageConverted(item.url!, newUrl)}
                                />
                              )
                            ) : (
                              <div className="w-full h-full flex flex-col items-center justify-center text-[10px] text-center p-2 text-[#48ABBF]/60 bg-[#48ABBF]/5">
                                <ImageIcon size={20} className="mb-1 opacity-40" />
                                <span className="uppercase font-bold tracking-tighter">{item.file?.name.split('.').pop()}</span>
                              </div>
                            )}
                            
                            {item.file && (
                              <div className="absolute top-1 left-1">
                                <span className="bg-[#48ABBF] text-[#051C30] text-[8px] font-bold px-1.5 py-0.5 rounded uppercase shadow-lg">New</span>
                              </div>
                            )}
                            {isVid && (
                              <div className="absolute bottom-1 right-1">
                                <span className="bg-purple-500 text-white text-[8px] font-bold px-1.5 py-0.5 rounded uppercase shadow-lg">Video</span>
                              </div>
                            )}
                          </div>

                          {/* Description & Controls */}
                          <div 
                            className="flex-1 flex flex-col gap-3 cursor-default"
                            onMouseDown={(e) => e.stopPropagation()}
                            onDragStart={(e) => e.stopPropagation()}
                            draggable="false"
                          >
                              <div className="flex items-start gap-6" draggable="false">
                                <div className="flex-1 flex flex-col gap-2" draggable="false">
                                  <textarea
                                    placeholder="Add description for this image..."
                                    value={item.description}
                                    draggable="false"
                                    onDragStart={(e) => e.stopPropagation()}
                                    onChange={(e) => updateImageDescription(item.id, e.target.value)}
                                    className="w-full bg-[#051C30]/30 border border-white/5 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#48ABBF]/50 transition-all resize-none h-20 cursor-text"
                                  />
                                  <input 
                                    type="text"
                                    placeholder="Asset Date (optional) e.g. 2024"
                                    value={item.date || ''}
                                    draggable="false"
                                    onDragStart={(e) => e.stopPropagation()}
                                    onChange={(e) => updateImageDate(item.id, e.target.value)}
                                    className="w-full bg-[#051C30]/30 border border-white/5 rounded-lg px-3 py-2 text-[11px] focus:outline-none focus:border-[#48ABBF]/50 transition-all cursor-text"
                                  />
                                  
                                  {isVid && (
                                    <div className="mt-2 space-y-2" draggable="false" onDragStart={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}>
                                      <span className="text-[10px] font-semibold text-[#48ABBF] uppercase tracking-wider block">Video Thumbnail (Auto-Generated / Replaceable)</span>
                                      {(item.thumbnailUrl || item.thumbnailFile) && (
                                        <div className="flex items-center gap-3">
                                          <div className="relative w-12 h-12 rounded overflow-hidden border border-white/10 bg-black/30">
                                            <img src={item.thumbnailUrl || (item.thumbnailFile ? URL.createObjectURL(item.thumbnailFile) : '')} className="w-full h-full object-cover" alt="" />
                                          </div>
                                          <div className="flex flex-col gap-0.5">
                                            {item.thumbnailFile && (
                                              <span className="text-[9px] text-white/50 truncate max-w-[140px]">{item.thumbnailFile.name}</span>
                                            )}
                                            <label className="cursor-pointer text-[10px] text-[#48ABBF] hover:text-white transition-colors font-bold">
                                              Replace
                                              <input type="file" className="hidden" accept="image/*" onChange={(e) => {
                                                if (e.target.files && e.target.files[0]) {
                                                  updateImageThumbnail(item.id, e.target.files[0]);
                                                }
                                              }} />
                                            </label>
                                          </div>
                                        </div>
                                      )}
                                      {!item.thumbnailUrl && !item.thumbnailFile && (
                                        <label className="relative flex items-center justify-center h-10 border border-dashed rounded-lg cursor-pointer transition-all border-white/10 hover:border-white/20">
                                          <input type="file" className="hidden" accept="image/*" onChange={(e) => {
                                            if (e.target.files && e.target.files[0]) {
                                              updateImageThumbnail(item.id, e.target.files[0]);
                                            }
                                          }} />
                                          <span className="text-[10px] text-white/40">Select Thumbnail</span>
                                        </label>
                                      )}
                                    </div>
                                  )}
                                </div>

                                <div className="flex flex-col gap-4 pt-1" draggable="false">
                                  <button 
                                    type="button"
                                    draggable="false"
                                    onDragStart={(e) => e.stopPropagation()}
                                    onClick={(e) => { e.stopPropagation(); removeImage(item.id); }}
                                    onMouseDown={(e) => e.stopPropagation()}
                                    className="p-3 text-red-400 hover:bg-red-500/10 rounded-xl transition-all cursor-pointer"
                                    title="Remove"
                                  >
                                    <Trash2 size={18} />
                                  </button>
                                  <DarkDatePicker
                                    value={item.date}
                                    onChange={(val) => updateImageDate(item.id, val)}
                                    buttonClassName="p-4 text-[#48ABBF] hover:bg-[#48ABBF]/10 rounded-xl transition-all cursor-pointer"
                                  />
                                </div>
                              </div>
                            {editingId && item.url && existingItems.length > 1 && (
                              <div className="mt-2 flex items-center gap-2">
                                <span className="text-[11px] text-white/40 uppercase tracking-wider font-semibold">Move to:</span>
                                <select
                                  defaultValue=""
                                  onClick={(e) => e.stopPropagation()}
                                  onChange={(e) => {
                                    const targetId = Number(e.target.value);
                                    if (targetId) {
                                      handleMoveImageToGroup(item, targetId);
                                      e.target.value = '';
                                    }
                                  }}
                                  className="bg-[#051C30] border border-white/10 rounded-lg px-2.5 py-1 text-xs text-white/80 focus:outline-none focus:border-[#48ABBF]"
                                >
                                  <option value="">Select target section...</option>
                                  {existingItems
                                    .filter((g) => g.id !== editingId)
                                    .map((g) => (
                                      <option key={g.id} value={g.id}>
                                        [{g.category}] {g.title}
                                      </option>
                                    ))}
                                </select>
                              </div>
                            )}
                            {item.file && (
                              <div className="text-[10px] text-white/30 truncate max-w-[300px]">
                                File: {item.file.name}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  
                  {gallery.length === 0 && (
                    <div className="py-20 flex flex-col items-center justify-center border-2 border-dashed border-white/5 rounded-3xl text-white/20">
                       <ImageIcon size={48} className="mb-4 opacity-20" />
                       <p className="text-sm font-medium">Your gallery is empty</p>
                       <p className="text-xs mt-1">Upload images to get started</p>
                    </div>
                  )}
                </div>
              </div>
            </div>


            <div className="flex flex-wrap gap-4">
              <button type="submit" disabled={isUploading || isBulkConverting} className="flex-1 h-16 bg-[#48ABBF] hover:bg-[#5bc0d4] disabled:opacity-50 text-[#051C30] font-bold text-lg rounded-2xl transition-all shadow-xl flex items-center justify-center gap-3">
                {isUploading ? <Loader2 className="animate-spin" /> : editingId ? <CheckCircle2 size={20}/> : <Upload size={20}/>}
                {editingId ? 'Save Changes' : 'Create Collection'}
              </button>

              {editingId && unconvertedCount > 0 && (
                <button 
                  type="button" 
                  disabled={isUploading || isBulkConverting}
                  onClick={handleBulkConvert}
                  className="px-6 h-16 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-400 font-bold rounded-2xl transition-all flex items-center gap-3 disabled:opacity-30"
                >
                  {isBulkConverting ? <Loader2 className="animate-spin" size={18} /> : <RefreshCw size={18} />}
                  Convert All ({unconvertedCount})
                </button>
              )}
              
              {editingId && (
                <button 
                  type="button" 
                  onClick={() => { setEditingId(null); setTitle(''); setDescription(''); setDate(''); setGallery([]); }}
                  className="px-8 h-16 border border-white/10 hover:bg-white/5 rounded-2xl transition-all text-white/60 font-medium"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        ) : activeTab === 'content' ? (
          <form onSubmit={handleSaveContent} className="space-y-10 bg-[#0F314D]/40 p-8 md:p-12 rounded-3xl border border-white/5 backdrop-blur-xl shadow-2xl animate-fadeIn">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <h2 className="text-2xl font-bold text-[#48ABBF] flex items-center gap-3">
                <FileText />
                Edit Site Text, CV / Bio &amp; Home Sections
              </h2>
              <button
                type="submit"
                disabled={isSavingContent}
                className="flex items-center gap-2 px-6 py-3 rounded-xl bg-[#48ABBF] text-[#051C30] font-bold text-sm uppercase tracking-wider hover:brightness-110 transition-all disabled:opacity-50"
              >
                {isSavingContent ? <Loader2 className="animate-spin" size={18} /> : <Save size={18} />}
                Save All Changes
              </button>
            </div>

            {isLoadingContent ? (
              <div className="py-16 flex flex-col items-center justify-center text-white/40">
                <Loader2 className="animate-spin mb-4" size={36} />
                <p>Loading site content...</p>
              </div>
            ) : (
              <div className="space-y-10">
                {/* Hero Intro */}
                <div className="space-y-3 bg-white/5 p-6 rounded-2xl border border-white/10">
                  <label className="text-xs font-bold uppercase tracking-widest text-[#48ABBF] block">
                    Home Hero Intro (after &quot;Hi, I&apos;m Naya&quot;)
                  </label>
                  <textarea
                    rows={2}
                    value={siteContent.heroSubtitle}
                    onChange={(e) => setSiteContent(prev => ({ ...prev, heroSubtitle: e.target.value }))}
                    className="w-full bg-[#051C30]/80 border border-white/10 rounded-xl px-4 py-3 text-white focus:border-[#48ABBF] focus:outline-none"
                  />
                </div>

                {/* About Me / CV Section */}
                <div className="space-y-5 bg-white/5 p-6 rounded-2xl border border-white/10">
                  <h3 className="text-lg font-bold text-white">About Me / CV Section (Footer)</h3>
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-widest text-[#48ABBF] block">
                      Headline (after &quot;Hi, I&apos;m Naya&quot;)
                    </label>
                    <input
                      type="text"
                      value={siteContent.aboutHeadline}
                      onChange={(e) => setSiteContent(prev => ({ ...prev, aboutHeadline: e.target.value }))}
                      className="w-full bg-[#051C30]/80 border border-white/10 rounded-xl px-4 py-3 text-white focus:border-[#48ABBF] focus:outline-none"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-widest text-[#48ABBF] block">
                      Bio Paragraph 1
                    </label>
                    <textarea
                      rows={4}
                      value={siteContent.aboutBio1}
                      onChange={(e) => setSiteContent(prev => ({ ...prev, aboutBio1: e.target.value }))}
                      className="w-full bg-[#051C30]/80 border border-white/10 rounded-xl px-4 py-3 text-white focus:border-[#48ABBF] focus:outline-none"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-widest text-[#48ABBF] block">
                      Bio Paragraph 2 (Experience / Current Work)
                    </label>
                    <textarea
                      rows={3}
                      value={siteContent.aboutBio2}
                      onChange={(e) => setSiteContent(prev => ({ ...prev, aboutBio2: e.target.value }))}
                      className="w-full bg-[#051C30]/80 border border-white/10 rounded-xl px-4 py-3 text-white focus:border-[#48ABBF] focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-xs font-bold uppercase tracking-widest text-[#48ABBF] block">Email</label>
                      <input
                        type="email"
                        value={siteContent.aboutEmail}
                        onChange={(e) => setSiteContent(prev => ({ ...prev, aboutEmail: e.target.value }))}
                        className="w-full bg-[#051C30]/80 border border-white/10 rounded-xl px-4 py-3 text-white focus:border-[#48ABBF] focus:outline-none"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-bold uppercase tracking-widest text-[#48ABBF] block">Instagram Handle</label>
                      <input
                        type="text"
                        value={siteContent.aboutInstagram}
                        onChange={(e) => setSiteContent(prev => ({ ...prev, aboutInstagram: e.target.value }))}
                        className="w-full bg-[#051C30]/80 border border-white/10 rounded-xl px-4 py-3 text-white focus:border-[#48ABBF] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Extra Social Links */}
                  <div className="space-y-3 pt-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold uppercase tracking-widest text-[#48ABBF] block">
                        Extra Links (Behance, Portfolio, etc.)
                      </label>
                      <button
                        type="button"
                        onClick={() => setSiteContent(prev => ({
                          ...prev,
                          socialLinks: [
                            ...(prev.socialLinks || []),
                            { label: '', url: '', icon: 'link' },
                          ],
                        }))}
                        className="px-3 py-1 rounded-lg bg-[#48ABBF]/20 text-[#48ABBF] hover:bg-[#48ABBF] hover:text-[#051C30] text-xs font-bold transition-all"
                      >
                        + Add Link
                      </button>
                    </div>
                    <div className="space-y-2">
                      {(siteContent.socialLinks || []).map((link, idx) => (
                        <div key={idx} className="grid grid-cols-1 md:grid-cols-[1fr_1.5fr_auto_auto] gap-2 items-center bg-[#051C30]/60 p-2.5 rounded-xl border border-white/10">
                          <input
                            type="text"
                            placeholder="Label (e.g. Behance)"
                            value={link.label}
                            onChange={(e) => setSiteContent(prev => ({
                              ...prev,
                              socialLinks: (prev.socialLinks || []).map((l, i) => i === idx ? { ...l, label: e.target.value } : l),
                            }))}
                            className="bg-[#051C30] border border-white/10 rounded-lg px-3 py-2 text-white text-xs focus:border-[#48ABBF] focus:outline-none"
                          />
                          <input
                            type="text"
                            placeholder="URL (https://...)"
                            value={link.url}
                            onChange={(e) => setSiteContent(prev => ({
                              ...prev,
                              socialLinks: (prev.socialLinks || []).map((l, i) => i === idx ? { ...l, url: e.target.value } : l),
                            }))}
                            className="bg-[#051C30] border border-white/10 rounded-lg px-3 py-2 text-white/80 text-xs focus:border-[#48ABBF] focus:outline-none"
                          />
                          <select
                            value={link.icon || 'link'}
                            onChange={(e) => setSiteContent(prev => ({
                              ...prev,
                              socialLinks: (prev.socialLinks || []).map((l, i) => i === idx ? { ...l, icon: e.target.value as 'behance' | 'instagram' | 'link' } : l),
                            }))}
                            className="bg-[#051C30] border border-white/10 rounded-lg px-2.5 py-2 text-white/80 text-xs focus:border-[#48ABBF] focus:outline-none"
                          >
                            <option value="behance">Behance Icon</option>
                            <option value="instagram">Instagram Icon</option>
                            <option value="link">Link Icon</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => setSiteContent(prev => ({
                              ...prev,
                              socialLinks: (prev.socialLinks || []).filter((_, i) => i !== idx),
                            }))}
                            className="p-2 text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
                            title="Remove link"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Home Category Sections */}
                <div className="space-y-5 bg-white/5 p-6 rounded-2xl border border-white/10">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold text-white">Home Page Category Cards</h3>
                    <button
                      type="button"
                      onClick={() => setSiteContent(prev => ({
                        ...prev,
                        categories: [
                          ...prev.categories,
                          { src: '/images/DigitalArt&Illustration.webp', title: 'New Section', subtitle: 'Description', href: '/digital-art', type: 'wide' }
                        ]
                      }))}
                      className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold uppercase tracking-wider"
                    >
                      <PlusCircle size={15} /> Add Card
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {siteContent.categories.map((cat, idx) => (
                      <div key={idx} className="bg-[#051C30]/60 border border-white/10 rounded-2xl p-5 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold uppercase tracking-widest text-[#48ABBF]">Card #{idx + 1}</span>
                          <div className="flex items-center gap-1">
                            {idx > 0 && (
                              <button
                                type="button"
                                onClick={() => setSiteContent(prev => {
                                  const next = [...prev.categories];
                                  [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                  return { ...prev, categories: next };
                                })}
                                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-white/70"
                              >
                                <ArrowUp size={14} />
                              </button>
                            )}
                            {idx < siteContent.categories.length - 1 && (
                              <button
                                type="button"
                                onClick={() => setSiteContent(prev => {
                                  const next = [...prev.categories];
                                  [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                                  return { ...prev, categories: next };
                                })}
                                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-white/70"
                              >
                                <ArrowDown size={14} />
                              </button>
                            )}
                            {siteContent.categories.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setSiteContent(prev => ({
                                  ...prev,
                                  categories: prev.categories.filter((_, i) => i !== idx)
                                }))}
                                className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/30 text-red-400"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </div>
                        <input
                          type="text"
                          placeholder="Title"
                          value={cat.title}
                          onChange={(e) => setSiteContent(prev => ({
                            ...prev,
                            categories: prev.categories.map((c, i) => i === idx ? { ...c, title: e.target.value } : c)
                          }))}
                          className="w-full bg-[#051C30] border border-white/10 rounded-xl px-3 py-2 text-white text-sm font-bold"
                        />
                        <textarea
                          rows={2}
                          placeholder="Subtitle"
                          value={cat.subtitle}
                          onChange={(e) => setSiteContent(prev => ({
                            ...prev,
                            categories: prev.categories.map((c, i) => i === idx ? { ...c, subtitle: e.target.value } : c)
                          }))}
                          className="w-full bg-[#051C30] border border-white/10 rounded-xl px-3 py-2 text-white text-sm"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            placeholder="Link (e.g. /digital-art)"
                            value={cat.href}
                            onChange={(e) => setSiteContent(prev => ({
                              ...prev,
                              categories: prev.categories.map((c, i) => i === idx ? { ...c, href: e.target.value } : c)
                            }))}
                            className="bg-[#051C30] border border-white/10 rounded-xl px-3 py-2 text-white/80 text-xs"
                          />
                          <select
                            value={cat.type}
                            onChange={(e) => setSiteContent(prev => ({
                              ...prev,
                              categories: prev.categories.map((c, i) => i === idx ? { ...c, type: e.target.value as 'wide' | 'narrow' } : c)
                            }))}
                            className="bg-[#051C30] border border-white/10 rounded-xl px-3 py-2 text-white/80 text-xs"
                          >
                            <option value="wide">Wide Card</option>
                            <option value="narrow">Narrow Card</option>
                          </select>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            placeholder="Image URL (e.g. /images/...)"
                            value={cat.src}
                            onChange={(e) => setSiteContent(prev => ({
                              ...prev,
                              categories: prev.categories.map((c, i) => i === idx ? { ...c, src: e.target.value } : c)
                            }))}
                            className="flex-1 bg-[#051C30] border border-white/10 rounded-xl px-3 py-2 text-white/60 text-xs"
                          />
                          <label className="px-3 py-2 rounded-xl bg-white/10 hover:bg-[#48ABBF]/20 text-white/80 hover:text-[#48ABBF] text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap">
                            Upload
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handleUploadCategoryCardImage(idx, file);
                              }}
                            />
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </form>
        ) : (
          <>
            {isLoadingItems ? (
              <div className="py-20 flex flex-col items-center justify-center text-white/40">
                <Loader2 className="animate-spin mb-4" size={40} />
                <p>Retrieving database records...</p>
              </div>
            ) : existingItems.length === 0 ? (
              <div className="py-20 text-center text-white/40 bg-[#0F314D]/20 rounded-3xl border border-dashed border-white/5">
                <ImageIcon size={48} className="mx-auto mb-4 opacity-20" />
                <p>The portfolio is empty. Add your first masterpiece!</p>
              </div>
            ) : (
              <div className="space-y-12 animate-fadeIn">
                {/* Category Filter Pills */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setManageFilter('all')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all ${manageFilter === 'all' ? 'bg-[#48ABBF] text-[#051C30]' : 'bg-[#0F314D]/60 text-white/60 hover:text-white border border-white/10'}`}
                  >
                    All ({existingItems.length})
                  </button>
                  {categories.map((cat) => {
                    const count = existingItems.filter((i) => i.category === cat.id).length;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setManageFilter(cat.id)}
                        className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all ${manageFilter === cat.id ? 'bg-[#48ABBF] text-[#051C30]' : 'bg-[#0F314D]/60 text-white/60 hover:text-white border border-white/10'}`}
                      >
                        {cat.label} ({count})
                      </button>
                    );
                  })}
                </div>

                {/* Separated Sections by Category */}
                {categories
                  .filter((cat) => manageFilter === 'all' || cat.id === manageFilter)
                  .map((cat) => {
                    const catItems = existingItems.filter((i) => i.category === cat.id);
                    if (catItems.length === 0) return null;
                    return (
                      <section key={cat.id} className="space-y-5">
                        <div className="flex items-center justify-between border-b border-white/10 pb-3">
                          <h2 className="text-xl md:text-2xl font-bold text-[#48ABBF] tracking-tight">
                            {cat.label}
                          </h2>
                          <span className="text-xs font-bold uppercase tracking-widest text-white/40">
                            {catItems.length} {catItems.length === 1 ? 'Collection' : 'Collections'}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                          {catItems.map((item) => (
                            <div key={item.id} className="group bg-[#0F314D]/40 border border-white/5 rounded-2xl overflow-hidden backdrop-blur-sm flex flex-col hover:border-[#48ABBF]/30 transition-all duration-300">
                              <div className="relative h-48 bg-black/30">
                                {isVideo(item.coverImage) ? (
                                  extractPosterUrl(item.coverImage) ? (
                                    <img
                                      src={extractPosterUrl(item.coverImage)}
                                      className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-all duration-500"
                                      alt=""
                                    />
                                  ) : (
                                    <video
                                      src={cleanVideoUrl(item.coverImage)}
                                      preload="metadata"
                                      muted
                                      playsInline
                                      className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-all duration-500 pointer-events-none"
                                    />
                                  )
                                ) : (
                                  <SmartImage 
                                    src={item.coverImage} 
                                    className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-all duration-500" 
                                    alt="" 
                                    onConverted={(newUrl) => handleImageConverted(item.coverImage, newUrl)}
                                  />
                                )}
                                <div className="absolute top-4 right-4 flex gap-2 translate-y-2 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 transition-all duration-300">
                                  <button onClick={() => handleEdit(item)} className="p-2.5 bg-black/60 hover:bg-[#48ABBF] hover:text-black rounded-xl backdrop-blur-md transition-all shadow-xl">
                                    <Edit size={18} />
                                  </button>
                                  <button onClick={() => handleDelete(item)} className="p-2.5 bg-black/60 hover:bg-red-500 rounded-xl backdrop-blur-md transition-all shadow-xl">
                                    <Trash2 size={18} />
                                  </button>
                                </div>
                              </div>
                              <div className="p-6 flex-1 flex flex-col bg-gradient-to-b from-transparent to-[#0F314D]/20">
                                <h3 className="font-bold text-xl mb-2 line-clamp-1 group-hover:text-[#48ABBF] transition-colors">{item.title}</h3>
                                <p className="text-white/50 text-sm line-clamp-2 mb-4 flex-1 leading-relaxed">{item.description}</p>
                                <div className="flex items-center justify-between pt-4 border-t border-white/5">
                                  <div className="flex flex-col gap-1">
                                    <div className="text-[10px] text-[#48ABBF] uppercase tracking-widest font-bold">
                                      {item.images?.length || 0} Assets
                                    </div>
                                    {item.date && (
                                      <div className="text-[10px] text-white/40 font-medium">
                                        {item.date}
                                      </div>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <select
                                      value={item.category}
                                      onChange={(e) => handleMoveSectionCategory(item, e.target.value)}
                                      title="Move section to another category"
                                      className="bg-[#051C30] border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white/75 focus:outline-none focus:border-[#48ABBF]"
                                    >
                                      {categories.map((c) => (
                                        <option key={c.id} value={c.id}>
                                          {c.label}
                                        </option>
                                      ))}
                                    </select>
                                    <button
                                      type="button"
                                      onClick={() => handleMoveGroup(item, 'up')}
                                      title="Move section earlier"
                                      className="p-1.5 rounded-lg bg-white/5 hover:bg-[#48ABBF]/20 text-white/60 hover:text-[#48ABBF] transition-colors"
                                    >
                                      <ArrowUp size={14} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleMoveGroup(item, 'down')}
                                      title="Move section later"
                                      className="p-1.5 rounded-lg bg-white/5 hover:bg-[#48ABBF]/20 text-white/60 hover:text-[#48ABBF] transition-colors"
                                    >
                                      <ArrowDown size={14} />
                                    </button>
                                    <span className="text-[10px] text-white/20 font-mono">
                                      #{item.displayOrder ?? 0} · ID: {item.id}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </section>
                    );
                  })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

