import type { Metadata } from "next";
import { HelpPage } from "@/components/help/help-page";
import { articlesFor } from "@/lib/help/access";

export const metadata: Metadata = { title: "Help Center", description: "Step-by-step help with rooms and the Stonehill Church Calendar." };

export default async function PublicHelp({ params }: PageProps<"/help/[[...slug]]">) {
  const { slug } = await params;
  return <div className="page-container py-8 sm:py-12"><HelpPage articles={articlesFor("visitor")} basePath="/help" slug={slug} /></div>;
}
