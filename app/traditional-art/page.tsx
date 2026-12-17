import GalleryPage from '../../components/GalleryPage';
import { getPortfolioGroupSummaries } from '../actions/portfolio';
import { getSiteContent } from '../actions/content';

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Traditional Art & Crafts",
  description: "A showcase of traditional art by Naya Al-Khoury, including water and acrylic paintings, clay sculptures, and handmade crafts.",
};

export const runtime = 'edge';
export const revalidate = 60;

export default async function TraditionalArtPage() {
  const [groups, siteContent] = await Promise.all([
    getPortfolioGroupSummaries('traditional-art'),
    getSiteContent(),
  ]);
  const pageTitle = siteContent.categories.find(c => c.href === '/traditional-art')?.title || "Traditional Art & Crafts";
  
  return <GalleryPage title={pageTitle} groups={groups} />;
}
