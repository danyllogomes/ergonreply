import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { auth, CREDENTIALS_PROVIDER_ID, signIn } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { getCampaignTemplate } from "@/lib/templates/campaign-templates";
import { ByErgon, LogoMark } from "@/components/site/logo";
import { siteClass } from "@/components/site/shell";
import Link from "next/link";
import { CaretLeftIcon } from "@/components/site/icons";
import { LivePanel } from "@/components/site/live-panel";
import { SdrPanel } from "@/components/site/sdr-panel";
import { PasswordField } from "@/components/site/password-field";
import "../site.css";

export async function generateMetadata() {
  const { t } = await getI18n();
  return {
    title: t("Login - Tessera"),
    description: t("Sign in to manage Instagram comment-to-DM campaigns."),
  };
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string;
    callbackUrl?: string;
    template?: string;
  }>;
}) {
  const { t } = await getI18n();
  const params = await searchParams;
  const failed = params.error === "1";
  const selectedTemplate = getCampaignTemplate(params.template);
  const templateCallbackUrl = selectedTemplate
    ? `/campaigns/new?template=${selectedTemplate.slug}`
    : null;
  const callbackUrl = params.callbackUrl ?? templateCallbackUrl ?? "/dashboard";

  // Checked here rather than in proxy.ts, which only sees that a cookie
  // exists: a session ended by a password change still has its cookie, and
  // bouncing it to the dashboard would loop straight back to this page.
  const session = await auth();
  if (session?.user?.id) {
    redirect(callbackUrl.startsWith("/") ? callbackUrl : "/dashboard");
  }

  async function login(formData: FormData) {
    "use server";
    try {
      await signIn(CREDENTIALS_PROVIDER_ID, {
        email: String(formData.get("email") ?? ""),
        password: String(formData.get("password") ?? ""),
        redirectTo: callbackUrl,
      });
    } catch (error) {
      // signIn redirects by throwing on success; only a rejected sign-in is
      // turned into the error state.
      if (error instanceof AuthError) {
        const query = new URLSearchParams({ error: "1" });
        if (params.callbackUrl) query.set("callbackUrl", params.callbackUrl);
        if (params.template) query.set("template", params.template);
        redirect(`/login?${query.toString()}`);
      }
      throw error;
    }
  }

  return (
    <div className={`${siteClass} signin`}>
      <div className="signin-form">
        <Link href="/" className="signin-back">
          <CaretLeftIcon /> {t("Back to home")}
        </Link>
        <div className="signin-inner">
          <div className="wordmark" style={{ fontSize: 24, lineHeight: "32px" }}>
            <LogoMark className="wordmark-mark" />
            <span className="wordmark-text"><span>Tessera</span><ByErgon /></span>
          </div>
          <h1>{t("Welcome back")}</h1>
          <p className="signin-lede">
            {selectedTemplate
              ? t("Sign in to use the {name} template.", { name: selectedTemplate.title })
              : t("Sign in with your email and password.")}
          </p>

          <div>
            {selectedTemplate && (
              <div className="signin-notice signin-notice-plain">
                {t("Template selected")}: <strong>{selectedTemplate.title}</strong>
              </div>
            )}
            {failed && (
              <div className="signin-notice" role="alert">
                {t("Could not sign in. Check your email and password, or wait a few minutes and try again.")}
              </div>
            )}
          </div>

          <form action={login}>
            <div>
              <label htmlFor="email">{t("Email")}</label>
              <div className="signin-field">
                <input id="email" name="email" type="email" required autoComplete="username" />
              </div>
            </div>
            <div>
              <label htmlFor="password">{t("Password")}</label>
              <PasswordField
                id="password"
                name="password"
                showLabel={t("Show password")}
                hideLabel={t("Hide password")}
              />
            </div>
            <button type="submit" className="signin-submit">
              {t("Sign in")}
            </button>
          </form>
        </div>
      </div>
      <div className="signin-art">
        <p>{t("Every comment answered, every lead in the inbox.")}</p>
        <LivePanel compact />
        <SdrPanel />
      </div>
    </div>
  );
}
