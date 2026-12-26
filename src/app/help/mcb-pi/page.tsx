import type { Metadata } from "next";
import { PublicPageShell } from "@/components/legal/public-page-shell";
import { McbPiHelpArticle } from "@/components/help/mcb-pi-help-article";
import { getDictionary } from "@/i18n/messages";
import { getLocale } from "@/lib/get-locale";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const d = getDictionary(locale);
  return {
    title: d.mcb_pi_help_title,
    description: d.mcb_pi_help_lead,
  };
}

export default async function McbPiHelpPage() {
  const locale = await getLocale();
  const d = getDictionary(locale);

  return (
    <PublicPageShell titleKey="mcb_pi_help_title" leadKey="mcb_pi_help_lead">
      <McbPiHelpArticle d={d} />
    </PublicPageShell>
  );
}