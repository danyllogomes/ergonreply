import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db/client";
import { adsResults } from "@/lib/ads/results";
import { getI18n } from "@/lib/i18n/server";
import { count, money, percent } from "@/components/results-ui";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ dias?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Results"), robots: { index: false, follow: false } };
}

export const dynamic = "force-dynamic";

/**
 * The client's results, through the link the team sent: what the ads cost and
 * what the people they brought became. No recommendations: those stay with
 * the team.
 */
export default async function ResultsPage({ params, searchParams }: Props) {
  const { t, locale } = await getI18n();
  const { slug } = await params;
  const days = [7, 30, 90].includes(Number((await searchParams).dias)) ? Number((await searchParams).dias) : 30;
  const numbers = await prisma.businessNumbers.findUnique({
    where: { resultsSlug: slug },
    include: { instagramAccount: { select: { id: true, username: true, workspaceId: true } } },
  });
  if (!numbers) notFound();
  const account = numbers.instagramAccount;
  const results = await adsResults({ workspaceId: account.workspaceId, instagramAccountId: account.id, days });
  const currency = results.targets.currency;
  const cash = (value: number | null | undefined, digits = 0) => money(value, currency, locale, digits);
  const totals = results.totals;
  const allPeople = results.sources.reduce((sum, source) => sum + source.people, 0);
  const allQualified = results.sources.reduce((sum, source) => sum + source.qualified, 0);
  const allWon = results.sources.reduce((sum, source) => sum + source.won, 0);
  const allRevenue = results.sources.reduce((sum, source) => sum + source.revenue, 0);

  return (
    <main className="min-h-screen bg-background text-foreground rise">
      <section className="border-b border-border bg-stone">
        <div className="mx-auto w-full max-w-6xl px-5 py-12 sm:px-6 lg:px-8">
          <p className="inline-flex rounded-full bg-surface px-3 py-1 text-xs font-semibold">@{account.username}</p>
          <h1 className="mt-5 text-4xl font-semibold tracking-[-0.03em]">{t("Results")}</h1>
          <div className="mt-4 flex flex-wrap gap-2 text-sm">
            {[7, 30, 90].map((value) => (
              <a
                key={value}
                href={`?dias=${value}`}
                className={`rounded-full border px-3 py-1 ${value === days ? "border-foreground font-semibold" : "border-border text-muted"}`}
              >
                {t("Last {count} days", { count: value })}
              </a>
            ))}
          </div>
        </div>
      </section>

      <div className="mx-auto w-full max-w-6xl space-y-8 px-5 py-10 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            [t("People who wrote"), count(allPeople, locale)],
            [t("Qualified leads"), count(allQualified, locale)],
            [t("Clients"), count(allWon, locale)],
            [t("Revenue"), cash(allRevenue || null)],
          ].map(([label, value]) => (
            <div key={label} className="panel p-5">
              <p className="text-xs font-medium text-muted">{label}</p>
              <p className="figure mt-2 text-3xl font-semibold tracking-tight">{value}</p>
            </div>
          ))}
        </div>

        {results.hasSpend && (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              [t("Ad spend"), cash(totals.spend)],
              [t("Cost per conversation"), cash(totals.costPerConversation, 2)],
              [t("Cost per qualified lead"), cash(totals.costPerQualified, 2)],
              [t("Cost per client"), cash(totals.costPerClient)],
            ].map(([label, value]) => (
              <div key={label} className="panel p-5">
                <p className="text-xs font-medium text-muted">{label}</p>
                <p className="figure mt-2 text-2xl font-semibold tracking-tight">{value}</p>
              </div>
            ))}
          </div>
        )}

        <section className="panel overflow-hidden">
          <h2 className="border-b border-border px-5 py-4 text-base font-semibold">{t("Where the leads came from")}</h2>
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted">
              <tr className="border-b border-border">
                <th className="px-5 py-2 font-medium" />
                <th className="px-3 py-2 text-right font-medium">{t("People")}</th>
                <th className="px-3 py-2 text-right font-medium">{t("Qualified")}</th>
                <th className="px-5 py-2 text-right font-medium">{t("Clients")}</th>
              </tr>
            </thead>
            <tbody>
              {results.sources.map((source) => (
                <tr key={source.source} className="border-b border-border last:border-0">
                  <td className="px-5 py-3">{t(source.source === "ad" ? "Ads" : source.source === "campaign" ? "Comment campaigns" : "Organic")}</td>
                  <td className="figure px-3 py-3 text-right">{count(source.people, locale)}</td>
                  <td className="figure px-3 py-3 text-right">
                    {count(source.qualified, locale)}{" "}
                    <span className="text-xs text-muted">{source.people ? percent(source.qualified / source.people, locale) : ""}</span>
                  </td>
                  <td className="figure px-5 py-3 text-right">{count(source.won, locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {results.ads.length > 0 && (
          <section className="panel overflow-hidden">
            <h2 className="border-b border-border px-5 py-4 text-base font-semibold">{t("Ads")}</h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="text-left text-xs text-muted">
                  <tr className="border-b border-border">
                    <th className="px-5 py-2 font-medium">{t("Ad")}</th>
                    {results.hasSpend && <th className="px-3 py-2 text-right font-medium">{t("Spend")}</th>}
                    <th className="px-3 py-2 text-right font-medium">{t("Conversations")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("Qualified")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("Clients")}</th>
                    {results.hasSpend && <th className="px-5 py-2 text-right font-medium">{t("Per qualified")}</th>}
                  </tr>
                </thead>
                <tbody>
                  {results.ads.map((ad) => (
                    <tr key={ad.id} className="border-b border-border last:border-0">
                      <td className="max-w-[320px] truncate px-5 py-3 font-medium">{ad.name}</td>
                      {results.hasSpend && <td className="figure px-3 py-3 text-right">{cash(ad.spend)}</td>}
                      <td className="figure px-3 py-3 text-right">{count(Math.max(ad.conversations, ad.people), locale)}</td>
                      <td className="figure px-3 py-3 text-right">{count(ad.qualified, locale)}</td>
                      <td className="figure px-3 py-3 text-right">{count(ad.won, locale)}</td>
                      {results.hasSpend && <td className="figure px-5 py-3 text-right">{cash(ad.costPerQualified, 2)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        <p className="text-xs text-muted">{t("Updated {date}.", { date: new Date().toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) })}</p>
      </div>
    </main>
  );
}
