import GalleryPage from '../../components/GalleryPage';
import { getPortfolioGroupSummaries } from '../actions/portfolio';

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Digital Art & Illustrations",
  description: "Explore the digital art gallery of Naya Al-Khoury, featuring illustrations created with Krita, StylusX, and Clip Studio Paint.",
};

export const runtime = 'edge';
export const revalidate = 60;

export default async function DigitalArtPage() {
  const groups = await getPortfolioGroupSummaries('digital-art');
  
  return <GalleryPage title="Digital Art & Illustrations" groups={groups} />;
}
