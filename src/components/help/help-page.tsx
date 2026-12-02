import { ArrowLeft, ArrowRight, BookOpenText, ZoomIn } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Button } from "@/components/ui/button";
import { helpScreenshots } from "@/lib/help/screenshots";
import { HELP_TOPICS, type HelpArticle, type HelpResult } from "@/lib/help/types";
import { HelpBrowser } from "./help-browser";

export function HelpPage({ articles, basePath, slug, planId }: {
  articles: readonly HelpArticle[];
  basePath: string;
  slug?: string[];
  planId?: string;
}) {
  if (slug?.length) {
    const article = slug.length === 1 ? articles.find(({ id }) => id === slug[0]) : undefined;
    if (!article) notFound();
    return <Guide article={article} basePath={basePath} planId={planId} />;
  }

  const index: HelpResult[] = articles.map(({ id, topic, title, summary, keywords, before, steps, result, help }) => ({
    id, topic, title, summary,
    searchText: [title, summary, HELP_TOPICS[topic], ...keywords, before, ...steps.flatMap(({ title, text }) => [title, text]), result, help].join(" "),
  }));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="flex items-start gap-4 rounded-2xl border bg-accent px-5 py-6 text-accent-foreground sm:px-8 sm:py-8">
        <span className="hidden rounded-xl border bg-card p-3 text-card-foreground sm:block"><BookOpenText aria-hidden className="size-6" /></span>
        <div className="space-y-1.5">
          <h1 className="text-3xl font-bold">Help Center</h1>
          <p>Find step-by-step guides for the things you do in Reserve-A-Room.</p>
        </div>
      </header>
      <HelpBrowser articles={index} basePath={basePath} />
    </div>
  );
}

function Guide({ article, basePath, planId }: { article: HelpArticle; basePath: string; planId?: string }) {
  return (
    <article className="mx-auto max-w-3xl space-y-6">
      <Button asChild variant="ghost" className="-ml-3">
        <Link href={basePath}><ArrowLeft aria-hidden /> All help topics</Link>
      </Button>
      <header className="space-y-2">
        <p className="text-sm font-medium text-muted-foreground">{HELP_TOPICS[article.topic]}</p>
        <h1 className="text-3xl font-bold">{article.title}</h1>
        <p className="text-muted-foreground">{article.summary}</p>
      </header>

      {article.before ? (
        <section className="space-y-1 rounded-xl border bg-accent p-4 text-accent-foreground">
          <h2 className="font-semibold">Before you start</h2>
          <p className="text-sm">{article.before}</p>
        </section>
      ) : null}

      <ol role="list" className="divide-y overflow-hidden rounded-xl border bg-card">
        {article.steps.map(({ title, text, screenshot }, index) => {
          const image = screenshot ? helpScreenshots.get(screenshot) : undefined;
          const imageBase = planId ? `/calendar-plan/${planId}/help-image` : "/api/help-images";
          const imageUrl = screenshot ? `${imageBase}/${screenshot}` : undefined;
          return (
            <li key={title} className="p-4 sm:p-6">
              <div className="flex items-start gap-3">
                <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">{index + 1}</span>
                <div className="min-w-0 space-y-1">
                  <h2 className="pt-1 text-lg font-semibold leading-tight">{title}</h2>
                  <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">{text}</p>
                </div>
              </div>
              {image && imageUrl ? (
                <figure className="mt-4 space-y-2 sm:ml-11">
                  <Image src={imageUrl} alt={image.alt} width={image.width} height={image.height} unoptimized className="h-auto max-w-full rounded-lg border" />
                  <figcaption>
                    <a href={imageUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-8 items-center gap-1.5 text-sm underline underline-offset-4">
                      <ZoomIn aria-hidden className="size-4" /> View larger screenshot <span className="sr-only">for {title} (opens in a new tab)</span>
                    </a>
                  </figcaption>
                </figure>
              ) : null}
            </li>
          );
        })}
      </ol>

      <section className="space-y-2 rounded-xl border bg-card p-4 sm:p-5">
        <h2 className="text-lg font-semibold">What happens next</h2>
        <p className="text-muted-foreground">{article.result}</p>
        {article.help ? <p className="text-sm text-muted-foreground">{article.help}</p> : null}
        {article.action ? (
          <Button asChild className="mt-2">
            <Link href={article.action.href}>{article.action.label} <ArrowRight aria-hidden /></Link>
          </Button>
        ) : null}
      </section>
    </article>
  );
}
