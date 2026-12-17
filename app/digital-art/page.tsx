import GalleryPage from '../../components/GalleryPage';
import { getPortfolioGroupSummaries } from '../actions/portfolio';
import { getSiteContent } from '../actions/content';

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Digital Art & Illustrations",
  description: "Explore the digital art gallery of Naya Al-Khoury, featuring illustrations created with Krita, StylusX, and Clip Studio Paint.",
};

export const runtime = 'edge';
export const revalidate = 60;

export default async function DigitalArtPage() {
  const [groups, siteContent] = await Promise.all([
    getPortfolioGroupSummaries('digital-art'),
    getSiteContent(),
  ]);
  const pageTitle = siteContent.categories.find(c => c.href === '/digital-art')?.title || "Digital Art & Illustrations";
  
  return <GalleryPage title={pageTitle} groups={groups} />;
}
