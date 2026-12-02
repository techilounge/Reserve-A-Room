import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { HelpPage } from "@/components/help/help-page";
import { Button } from "@/components/ui/button";
import { articlesFor, hasPlannerHelpAccess } from "@/lib/help/access";

export const metadata: Metadata = { title: "Planner Help Center", robots: { index: false, follow: false } };

export default async function PlannerHelp({ params }: PageProps<"/calendar-plan/[planId]/help/[[...slug]]">) {
  const { planId, slug } = await params;
  if (!await hasPlannerHelpAccess(planId)) notFound();
  const planPath = `/calendar-plan/${planId}`;
  return (
    <main className="mx-auto max-w-4xl space-y-4 px-5 py-8 sm:py-12">
      {slug?.length ? null : (
        <Button asChild variant="ghost" className="-ml-3">
          <Link href={planPath}><ArrowLeft aria-hidden /> Back to your plan</Link>
        </Button>
      )}
      <HelpPage articles={articlesFor("planner")} basePath={`${planPath}/help`} slug={slug} planId={planId} />
    </main>
  );
}
