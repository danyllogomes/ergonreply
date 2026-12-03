import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { auth, CREDENTIALS_PROVIDER_ID, signIn } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { getCampaignTemplate } from "@/lib/templates/campaign-templates";
import { DemoNotice } from "@/components/demo-notice";
import { isPublicDemoHost } from "@/lib/env";
import { LogoMark } from "@/components/site/logo";
import { siteClass } from "@/components/site/shell";
import Link from "next/link";
import { ArrowUpRightIcon, CaretLeftIcon } from "@/components/site/icons";
import "../site.css";

const GITHUB_URL = "https://github.com/diwenne/openreply";
const SETUP_DOCS_URL = `${GITHUB_URL}/blob/main/docs/setup.md`;

export async function generateMetadata() {
  const { t } = await getI18n();
  return {
    title: t("Login - OpenReply"),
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
  if (await isPublicDemoHost()) {
    return (
      <div className={`${siteClass} auth`}>
        <Link href="/" className="auth-back body-5">
          <CaretLeftIcon /> Back to home
        </Link>
        <div className="auth-card">
          <div>
            <div className="auth-head">
              <h1 className="heading-5">{t("Sign-in is off on this demo")}</h1>
              <p className="body-6">
                {t("This is the public demo — it doesn’t create real accounts or send DMs. To use OpenReply for real, clone it and run your own instance with your own Meta app and domain.")}
              </p>
            </div>
            <a
              href={SETUP_DOCS_URL}
              target="_blank"
              rel="noreferrer"
              className="btn btn-primary button-md"
            >
              {t("Clone it yourself")} <ArrowUpRightIcon />
            </a>
          </div>
        </div>
      </div>
    );
  }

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
    <div className={`${siteClass} auth`}>
      <Link href="/" className="auth-back body-5">
        <CaretLeftIcon /> {t("Back to home")}
      </Link>
      <div style={{ width: "100%", maxWidth: 416 }}>
        <DemoNotice variant="panel" />
        <div className="auth-card">
          <div>
            <div className="auth-head">
              <h1 className="wordmark" style={{ fontSize: 32, lineHeight: "40px" }}>
                <LogoMark className="wordmark-mark" />
                <span>OpenReply</span>
              </h1>
              <p className="body-6">
                {selectedTemplate
                  ? t("Sign in to use the {name} template.", { name: selectedTemplate.title })
                  : t("Sign in with your email and password.")}
              </p>
            </div>

            {selectedTemplate && (
              <div className="notice body-6">
                <span className="caption-4 muted">{t("Template selected")}</span>
                <p className="body-4">{selectedTemplate.title}</p>
              </div>
            )}

            {failed && (
              <div className="notice body-6" role="alert">
                {t("Could not sign in. Check your email and password, or wait a few minutes and try again.")}
              </div>
            )}

            <form action={login}>
              <div className="field">
                <label htmlFor="email">{t("Email")}</label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  autoComplete="username"
                  className="input"
                />
              </div>
              <div className="field">
                <label htmlFor="password">{t("Password")}</label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  required
                  autoComplete="current-password"
                  className="input"
                />
              </div>
              <button type="submit" className="btn btn-primary button-md">
                {t("Sign in")}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
