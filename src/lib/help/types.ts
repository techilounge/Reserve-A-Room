export const HELP_TOPICS = {
  rooms: "Rooms and reservations",
  calendar: "Church Calendar",
  planning: "Ministry planning",
  reviews: "Staff reviews",
  setup: "Site and calendar setup",
} as const;

export type HelpTopic = keyof typeof HELP_TOPICS;
export type HelpAudience = "visitor" | "planner" | "staff" | "super_admin";
export type HelpStep = { title: string; text: string; screenshot?: string };

export type HelpArticle = {
  id: string;
  audience: HelpAudience;
  topic: HelpTopic;
  title: string;
  summary: string;
  keywords: readonly string[];
  before?: string;
  steps: readonly HelpStep[];
  result: string;
  help?: string;
  action?: { label: string; href: string };
};

export type HelpResult = Pick<HelpArticle, "id" | "topic" | "title" | "summary"> & { searchText: string };
