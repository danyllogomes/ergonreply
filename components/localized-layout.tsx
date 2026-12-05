import { I18nProvider } from "@/lib/i18n/provider";
import { getI18n } from "@/lib/i18n/server";
import LanguageSwitcher from "@/components/language-switcher";

// Keep request cookies below the root layout so marketing pages stay static.
export default async function LocalizedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { locale } = await getI18n();
  return (
    <I18nProvider locale={locale}>
      {/* Floats over the corner, so the page keeps the whole height of the screen. */}
      <div className="pointer-events-none absolute right-8 top-7 z-20">
        <LanguageSwitcher compact />
      </div>
      {children}
    </I18nProvider>
  );
}
