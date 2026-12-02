"use client";

import { ArrowRight, Search } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { HELP_TOPICS, type HelpResult, type HelpTopic } from "@/lib/help/types";

function normalize(value: string) {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

const QUESTION_WORDS = new Set(["a", "an", "can", "do", "how", "i", "my", "please", "the", "to"]);

export function HelpBrowser({ articles, basePath }: { articles: readonly HelpResult[]; basePath: string }) {
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState("");
  const searchInput = useRef<HTMLInputElement>(null);
  const terms = normalize(query).filter((term) => !QUESTION_WORDS.has(term));
  const topics = (Object.keys(HELP_TOPICS) as HelpTopic[]).filter((key) => articles.some((article) => article.topic === key));
  const results = articles.filter((article) => {
    if (topic && article.topic !== topic) return false;
    const text = normalize(article.searchText).join(" ");
    return terms.every((term) => text.includes(term));
  });

  function resetFilters() {
    setQuery("");
    setTopic("");
    searchInput.current?.focus();
  }

  return (
    <div className="space-y-6">
      <div role="search" aria-label="Find a guide" className="grid items-end gap-3 rounded-xl border bg-card p-4 sm:grid-cols-[1fr_minmax(12rem,auto)_auto] sm:p-5">
        <div className="space-y-1.5">
          <label htmlFor="help-search" className="text-sm font-medium">Search guides</label>
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input id="help-search" ref={searchInput} type="search" value={query} placeholder="Try “calendar” or “room”"
              className="pl-9" onChange={(event) => setQuery(event.target.value)} />
          </div>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="help-topic" className="text-sm font-medium">Topic</label>
          <NativeSelect id="help-topic" value={topic} onChange={(event) => setTopic(event.target.value)}>
            <option value="">All topics</option>
            {topics.map((key) => <option key={key} value={key}>{HELP_TOPICS[key]}</option>)}
          </NativeSelect>
        </div>
        <Button type="button" variant="outline" onClick={resetFilters} disabled={!query && !topic}>Clear filters</Button>
      </div>

      <p role="status" className="text-sm text-muted-foreground">{results.length} {results.length === 1 ? "guide" : "guides"}</p>
      {results.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-card p-6">
          <h2 className="text-lg font-semibold">No guides found</h2>
          <p className="mt-1 text-sm text-muted-foreground">Try a shorter search or choose a different topic.</p>
        </div>
      ) : topics.map((key) => {
        const entries = results.filter((entry) => entry.topic === key);
        if (!entries.length) return null;
        return (
          <section key={key} aria-labelledby={`help-topic-${key}`} className="space-y-3">
            <h2 id={`help-topic-${key}`} className="text-xl font-semibold">{HELP_TOPICS[key]}</h2>
            <ul className="grid gap-3 md:grid-cols-2">
              {entries.map(({ id, title, summary }) => (
                <li key={id}>
                  <Link href={`${basePath}/${id}`} className="group flex h-full items-start justify-between gap-3 rounded-xl border bg-card p-4 transition-colors hover:border-primary/50 hover:bg-accent/40 sm:p-5">
                    <div className="min-w-0 space-y-1">
                      <h3 className="text-base leading-snug font-semibold">{title}</h3>
                      <p className="text-sm text-muted-foreground">{summary}</p>
                    </div>
                    <ArrowRight aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
