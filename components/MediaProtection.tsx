'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { getCachedIsAdmin } from './SmartImage';

export default function MediaProtection() {
  const [isAdmin, setIsAdmin] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    let active = true;
    getCachedIsAdmin().then((admin) => {
      if (!active) return;
      setIsAdmin(admin);
      if (admin) {
        document.documentElement.dataset.admin = 'true';
      } else {
        delete document.documentElement.dataset.admin;
      }
    });
    return () => {
      active = false;
    };
  }, [pathname]);

  useEffect(() => {
    if (isAdmin || pathname?.startsWith('/admin')) return;

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const handleDragStart = (e: DragEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'IMG' || target.tagName === 'VIDEO' || target.tagName === 'CANVAS')) {
        e.preventDefault();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && (key === 's' || key === 'u')) {
        e.preventDefault();
      }
    };

    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('dragstart', handleDragStart);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('dragstart', handleDragStart);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isAdmin, pathname]);

  return null;
}

