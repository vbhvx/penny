import { NextRequest, NextResponse } from "next/server";
import { clientInfo, createMfaToken, getSessionCookieOptions, mfaCookieOptions } from "@/lib/auth/session";
import { safeEqual } from "@/lib/crypto";
import { safeNext } from "@/lib/api/guard";
import { appUrl } from "@/lib/mail";
import { isProvider, loginWithOAuth, providerConfigured } from "@/modules/identity/oauth";

export async function GET(req: NextRequest, { params }: { params: { provider: string } }) {
  const fail = (code: string) => NextResponse.redirect(`${appUrl()}/login?error=${code}`);
  if (!isProvider(params.provider) || !providerConfigured(params.provider)) return fail("oauth_unavailable");

  const state = req.nextUrl.searchParams.get("state") ?? "";
  const code = req.nextUrl.searchParams.get("code") ?? "";
  const expected = req.cookies.get("penny_oauth_state")?.value ?? "";
  if (!code || !expected || !safeEqual(state, expected)) return fail("oauth_failed");

  try {
    const next = safeNext(req.cookies.get("penny_oauth_next")?.value) ?? "/dashboard";
    const result = await loginWithOAuth(params.provider, code, clientInfo(req));
    const res = NextResponse.redirect(`${appUrl()}${result.kind === "mfa" ? `/verify-otp?next=${encodeURIComponent(next)}` : next}`);
    if (result.kind === "mfa") res.cookies.set({ ...mfaCookieOptions(), value: await createMfaToken(result.userId) });
    else res.cookies.set({ ...getSessionCookieOptions(), value: result.token });
    res.cookies.set({ name: "penny_oauth_state", value: "", path: "/api/v1/auth/oauth", maxAge: 0 });
    res.cookies.set({ name: "penny_oauth_next", value: "", path: "/api/v1/auth/oauth", maxAge: 0 });
    return res;
  } catch (err: any) {
    return fail(err?.code === "ACCOUNT_DEACTIVATED" ? "deactivated" : "oauth_failed");
  }
}
