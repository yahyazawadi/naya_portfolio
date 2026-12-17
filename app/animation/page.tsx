import GalleryPage from '../../components/GalleryPage';
import { getPortfolioGroupSummaries } from '../actions/portfolio';
import { getSiteContent } from '../actions/content';

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Animations & Motion Graphics",
  description: "Animation and motion graphics portfolio of Naya Al-Khoury. Featuring projects created with Krita, Adobe Animate, and After Effects.",
};

// Disabled edge runtime for local dev stability
// export const runtime = 'edge';
export const revalidate = 60;

export default async function AnimationPage() {
  const [groups, siteContent] = await Promise.all([
    getPortfolioGroupSummaries('animation'),
    getSiteContent(),
  ]);
  const pageTitle = siteContent.categories.find(c => c.href === '/animation')?.title || "Animations & Motion Graphics";
  
  return <GalleryPage title={pageTitle} groups={groups} />;
}
