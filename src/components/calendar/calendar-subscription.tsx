"use client";

import { CalendarPlus, Check, Copy, Download, ExternalLink } from "lucide-react";
import { useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

export function CalendarSubscription({ feedUrl, isPreview }: { feedUrl: string; isPreview: boolean }) {
  const inputId = useId();
  const urlField = useRef<HTMLInputElement>(null);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "manual">("idle");

  async function copyFeedUrl() {
    try {
      await navigator.clipboard.writeText(feedUrl);
      setCopyState("copied");
    } catch {
      urlField.current?.focus();
      urlField.current?.select();
      setCopyState("manual");
    }
  }

  return (
    <Dialog onOpenChange={() => setCopyState("idle")}>
      <DialogTrigger asChild>
        <Button type="button" size="lg"><CalendarPlus aria-hidden /> Add to my calendar</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-5 sm:max-w-lg sm:p-6">
        <DialogHeader className="pr-8">
          <DialogTitle className="text-xl">Add to my calendar</DialogTitle>
          <DialogDescription>
            Add Stonehill events to your calendar to see new events, time changes, and cancellations.
          </DialogDescription>
        </DialogHeader>

        {isPreview ? (
          <p className="rounded-lg border border-warning-border bg-warning-soft px-3 py-2 text-warning-soft-foreground">
            Automatic calendar updates are unavailable in this preview. You can download a copy below.
          </p>
        ) : null}

        <div className="min-w-0 space-y-2">
          <label htmlFor={inputId} className="font-medium">Calendar link</label>
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
            <Input id={inputId} ref={urlField} value={feedUrl} readOnly onFocus={(event) => event.currentTarget.select()} />
            <Button type="button" onClick={copyFeedUrl}>
              {copyState === "copied" ? <Check aria-hidden /> : <Copy aria-hidden />}
              Copy calendar link
            </Button>
          </div>
          <p role="status" className="text-sm text-muted-foreground">
            {copyState === "copied" ? "Calendar link copied." : copyState === "manual" ? "The link is selected. Copy it from the box above." : ""}
          </p>
        </div>

        <div className="space-y-2 rounded-xl bg-muted/55 p-4">
          <h3 className="font-semibold">Google Calendar</h3>
          <p className="text-muted-foreground">
            On a computer, select <strong>Copy calendar link</strong>, then open Google Calendar. Paste the link and select <strong>Add calendar</strong>.
          </p>
          <Button asChild variant="outline">
            <a href="https://calendar.google.com/calendar/u/0/r/settings/addbyurl" target="_blank" rel="noopener noreferrer">
              Open Google Calendar <ExternalLink aria-hidden /><span className="sr-only"> (opens in a new tab)</span>
            </a>
          </Button>
          <p className="text-muted-foreground">Using a different calendar app? Look for an option to add a calendar from a link.</p>
        </div>

        <div className="space-y-2 border-t pt-4">
          <p className="text-muted-foreground">Download a one-time copy of the schedule.</p>
          <Button asChild variant="outline">
            <a href="/api/calendar/public.ics" download="stonehill-church-calendar.ics"><Download aria-hidden /> Download calendar file</a>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
