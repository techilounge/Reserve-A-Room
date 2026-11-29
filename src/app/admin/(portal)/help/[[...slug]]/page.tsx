import type { Metadata } from "next";
import { HelpPage } from "@/components/help/help-page";
import { requireStaffPage } from "@/lib/auth/guards";
import { articlesFor } from "@/lib/help/access";

export const metadata: Metadata = { title: "Staff Help Center" };

export default async function StaffHelp({ params }: PageProps<"/admin/help/[[...slug]]">) {
  const [profile, { slug }] = await Promise.all([requireStaffPage("/admin/help"), params]);
  return <HelpPage articles={articlesFor(profile.role)} basePath="/admin/help" slug={slug} />;
}
