import { NextRequest, NextResponse } from "next/server";
import { handleCrmReturn } from "@/lib/crm/inbound";

export const runtime = "nodejs";

/**
 * What became of a lead, sent by the workspace's CRM. Authenticated by the
 * workspace's key, in the x-tessera-key header, as a bearer token or as
 * ?key= for CRMs that can only set the address.
 */
export async function POST(request: NextRequest) {
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const key = request.headers.get("x-tessera-key") || bearer || request.nextUrl.searchParams.get("key") || "";
  const raw = await request.text();
  if (raw.length > 512_000) return NextResponse.json({ ok: false, error: "body too large" }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    // Some automations send a form instead of JSON.
    body = Object.fromEntries(new URLSearchParams(raw));
  }
  const result = await handleCrmReturn(key.trim(), body);
  return NextResponse.json(
    { ok: result.status === 200, ...(result.error ? { error: result.error } : {}), results: result.results },
    { status: result.status },
  );
}

/** A CRM checking that the address answers. */
export async function GET() {
  return NextResponse.json({
    ok: true,
    formato: { lead_id: "código enviado pela Tessera", status: "novo | qualificado | no_crm | em_negociacao | cliente | perdido", valor: 0, motivo: "" },
  });
}
