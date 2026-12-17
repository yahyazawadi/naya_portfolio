import GalleryPage from '../../components/GalleryPage';
import { getPortfolioGroupSummaries } from '../actions/portfolio';
import { getSiteContent } from '../actions/content';

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Graphic Design",
  description: "Professional graphic design portfolio of Naya Al-Khoury, featuring branding and visual assets created in Adobe Illustrator and Photoshop.",
};

export const runtime = 'edge';
export const revalidate = 60;

export default async function GraphicDesignPage() {
  const [groups, siteContent] = await Promise.all([
    getPortfolioGroupSummaries('graphic-design'),
    getSiteContent(),
  ]);
  const pageTitle = siteContent.categories.find(c => c.href === '/graphic-design')?.title || "Graphic Design";
  
  return <GalleryPage title={pageTitle} groups={groups} />;
}
