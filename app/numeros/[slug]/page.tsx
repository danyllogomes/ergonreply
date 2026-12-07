import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db/client";
import { getI18n } from "@/lib/i18n/server";
import { NumbersForm } from "./numbers-form";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Your numbers"), robots: { index: false, follow: false } };
}

/** The client fills in what a sale is worth to them, through the link the team sent. No login. */
export default async function NumbersPage({ params }: Props) {
  const { t } = await getI18n();
  const { slug } = await params;
  const numbers = await prisma.businessNumbers.findUnique({
    where: { numbersSlug: slug },
    include: { instagramAccount: { select: { username: true } } },
  });
  if (!numbers) notFound();

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto w-full max-w-xl px-5 py-14">
        <p className="inline-flex rounded-full bg-surface px-3 py-1 text-xs font-semibold">@{numbers.instagramAccount.username}</p>
        <h1 className="mt-5 text-3xl font-semibold tracking-tight">{t("Your numbers")}</h1>
        <p className="mt-3 text-sm text-muted">
          {t("With the average ticket and the margin, we know how much a new client can cost in ads and still pay off, and we judge each ad by it. Only the team that serves you sees these numbers.")}
        </p>
        <NumbersForm
          slug={slug}
          currency={numbers.currency}
          initial={{
            averageTicket: numbers.averageTicket,
            marginPct: numbers.marginPct,
            maxCostPerClient: numbers.maxCostPerClient,
          }}
        />
      </div>
    </main>
  );
}
