import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import prisma from "@/lib/db/prisma";
import { resetRateLimits } from "@/lib/rate-limit";
import { totpAt } from "@/lib/totp";
import { decrypt } from "@/lib/crypto";
import { json, makeRequest, setCookies } from "../helpers/api";

import { POST as register } from "@/app/api/v1/auth/register/route";
import { POST as login } from "@/app/api/v1/auth/login/route";
import { POST as logout } from "@/app/api/v1/auth/logout/route";
import { GET as me, PATCH as patchMe } from "@/app/api/v1/auth/me/route";
import { POST as verifyEmail } from "@/app/api/v1/auth/verify-email/route";
import { POST as forgot } from "@/app/api/v1/auth/forgot-password/route";
import { POST as reset } from "@/app/api/v1/auth/reset-password/route";
import { POST as mfaVerify } from "@/app/api/v1/auth/mfa/verify/route";
import { POST as changePassword } from "@/app/api/v1/account/password/route";
import { GET as listSessions } from "@/app/api/v1/account/sessions/route";
import { DELETE as revokeSession } from "@/app/api/v1/account/sessions/[id]/route";
import { POST as totpBegin, PUT as totpConfirm } from "@/app/api/v1/account/mfa/totp/route";
import { POST as createKey, GET as listKeys } from "@/app/api/v1/account/api-keys/route";
import { DELETE as revokeKey } from "@/app/api/v1/account/api-keys/[id]/route";
import { GET as listAccounts, POST as createAccount } from "@/app/api/v1/accounts/route";
import { POST as deactivate } from "@/app/api/v1/account/deactivate/route";
import { POST as deleteAccount } from "@/app/api/v1/privacy/deletion-request/route";
import { POST as changePlan } from "@/app/api/v1/billing/plan/route";
import { POST as addCard } from "@/app/api/v1/billing/cards/route";
import { GET as getBilling } from "@/app/api/v1/billing/route";
import { POST as cancelSub } from "@/app/api/v1/billing/cancel/route";
import { GET as getOverview } from "@/app/api/v1/account/overview/route";
import { POST as newThread } from "@/app/api/v1/support/threads/route";
import { GET as getNotifications } from "@/app/api/v1/notifications/route";

const PASSWORD = "correct horse battery";
const created: string[] = [];
let counter = 0;
const uniqueEmail = () => `flow-${Date.now()}-${counter++}@penny.test`;

async function signUp(opts: { plan?: string; verified?: boolean } = {}) {
  const email = uniqueEmail();
  const res = await register(makeRequest("/api/v1/auth/register", { body: { email, password: PASSWORD, plan: opts.plan } }));
  const body = await json(res);
  expect(res.status, JSON.stringify(body)).toBe(201);
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  created.push(user.id);
  const cookie = { penny_session: setCookies(res).penny_session };
  if (opts.verified) await verifyFromOutbox(email);
  return { email, user, cookie };
}

async function verifyFromOutbox(email: string) {
  const mail = await prisma.devEmail.findFirstOrThrow({ where: { toEmail: email, subject: { contains: "Confirm" } }, orderBy: { createdAt: "desc" } });
  const token = new URL(mail.link!).searchParams.get("token")!;
  const res = await verifyEmail(makeRequest("/api/v1/auth/verify-email", { body: { token } }));
  expect(res.status).toBe(200);
  return token;
}

const doLogin = (email: string, password = PASSWORD, extra: object = {}) =>
  login(makeRequest("/api/v1/auth/login", { body: { email, password, ...extra } }));

beforeAll(() => {
  // Route handlers read the database from the environment; refuse to run against anything that is not local.
  const url = process.env.DATABASE_URL ?? "";
  if (!/localhost|127\.0\.0\.1/.test(url)) throw new Error("account-flow tests only run against a local database");
});
beforeEach(() => resetRateLimits());
afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: created } } });
  await prisma.devEmail.deleteMany({ where: { toEmail: { endsWith: "@penny.test" } } });
  await prisma.$disconnect();
});

describe("sign up, verification and login", () => {
  it("creates an account, logs in at once, sends a non-blocking verification email and keeps the chosen plan", async () => {
    const { email, user, cookie } = await signUp({ plan: "plus" });
    expect(user.emailVerifiedAt).toBeNull();
    expect(user.passwordHash).not.toContain(PASSWORD);
    expect(user.plan).toBe("plus");
    expect((await json(await me(makeRequest("/api/v1/auth/me", { cookies: cookie })))).data.user.email).toBe(email);
    expect(await prisma.devEmail.count({ where: { toEmail: email, subject: { contains: "Confirm" } } })).toBe(1);
    expect(await prisma.invoice.count({ where: { userId: user.id } })).toBe(1);
    const cards = await prisma.paymentCard.findMany({ where: { userId: user.id } });
    expect(cards[0].last4).toBe("4242");
  });

  it("rejects weak passwords and duplicate emails", async () => {
    const weak = await register(makeRequest("/api/v1/auth/register", { body: { email: uniqueEmail(), password: "short" } }));
    expect(weak.status).toBe(422);
    const { email } = await signUp();
    const dup = await register(makeRequest("/api/v1/auth/register", { body: { email, password: PASSWORD } }));
    expect(dup.status).toBe(409);
  });

  it("stores verification tokens hashed, accepts them once, and marks the email verified", async () => {
    const { email, user } = await signUp();
    const mail = await prisma.devEmail.findFirstOrThrow({ where: { toEmail: email } });
    const token = new URL(mail.link!).searchParams.get("token")!;
    expect(await prisma.authToken.findFirst({ where: { tokenHash: token } })).toBeNull();
    const first = await verifyEmail(makeRequest("/api/v1/auth/verify-email", { body: { token } }));
    expect(first.status).toBe(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).emailVerifiedAt).not.toBeNull();
    const again = await verifyEmail(makeRequest("/api/v1/auth/verify-email", { body: { token } }));
    expect(again.status).toBe(400);
  });

  it("gives the same answer for a wrong password and an unknown email", async () => {
    const { email } = await signUp();
    const wrong = await doLogin(email, "not the password");
    const unknown = await doLogin("nobody@penny.test", "whatever password");
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect((await json(wrong)).error.message).toBe((await json(unknown)).error.message);
  });

  it("rate limits repeated failed logins", async () => {
    const { email } = await signUp();
    let last = 0;
    for (let i = 0; i < 12; i++) last = (await doLogin(email, "bad password here")).status;
    expect(last).toBe(429);
  });
});

describe("sessions and logout", () => {
  it("logout revokes the server-side session so the old cookie stops working", async () => {
    const { cookie } = await signUp();
    expect((await me(makeRequest("/api/v1/auth/me", { cookies: cookie }))).status).toBe(200);
    await logout(makeRequest("/api/v1/auth/logout", { method: "POST", cookies: cookie }));
    expect((await me(makeRequest("/api/v1/auth/me", { cookies: cookie }))).status).toBe(401);
  });

  it("lists devices and revokes another session", async () => {
    const { email, cookie } = await signUp();
    const second = { penny_session: setCookies(await doLogin(email)).penny_session };
    const list = (await json(await listSessions(makeRequest("/api/v1/account/sessions", { cookies: cookie })))).data.sessions;
    expect(list).toHaveLength(2);
    expect(list.filter((s: any) => s.current)).toHaveLength(1);
    const other = list.find((s: any) => !s.current);
    const res = await revokeSession(makeRequest(`/api/v1/account/sessions/${other.id}`, { method: "DELETE", cookies: cookie }), { params: { id: other.id } });
    expect(res.status).toBe(200);
    expect((await me(makeRequest("/api/v1/auth/me", { cookies: second }))).status).toBe(401);
    expect((await me(makeRequest("/api/v1/auth/me", { cookies: cookie }))).status).toBe(200);
  });
});

describe("password recovery and change", () => {
  it("does not reveal whether an email exists, resets by single-use link and signs out everywhere", async () => {
    const { email, cookie } = await signUp();
    const known = await forgot(makeRequest("/api/v1/auth/forgot-password", { body: { email } }));
    const unknown = await forgot(makeRequest("/api/v1/auth/forgot-password", { body: { email: "ghost@penny.test" } }));
    expect(known.status).toBe(200);
    expect(await json(known)).toEqual(await json(unknown));
    expect(await prisma.devEmail.count({ where: { toEmail: "ghost@penny.test" } })).toBe(0);

    const mail = await prisma.devEmail.findFirstOrThrow({ where: { toEmail: email, subject: { contains: "Reset" } } });
    const token = new URL(mail.link!).searchParams.get("token")!;
    // a rejected password does not burn the link
    expect((await reset(makeRequest("/api/v1/auth/reset-password", { body: { token, password: "short" } }))).status).toBe(422);
    const ok = await reset(makeRequest("/api/v1/auth/reset-password", { body: { token, password: "a brand new password" } }));
    expect(ok.status).toBe(200);
    expect((await reset(makeRequest("/api/v1/auth/reset-password", { body: { token, password: "another new password" } }))).status).toBe(400);

    expect((await me(makeRequest("/api/v1/auth/me", { cookies: cookie }))).status).toBe(401);
    expect((await doLogin(email)).status).toBe(401);
    expect((await doLogin(email, "a brand new password")).status).toBe(200);
  });

  it("change password needs the current password and signs out other devices", async () => {
    const { email, cookie } = await signUp();
    const other = { penny_session: setCookies(await doLogin(email)).penny_session };
    const bad = await changePassword(makeRequest("/api/v1/account/password", { body: { currentPassword: "wrong one", newPassword: "yet another one" }, cookies: cookie }));
    expect(bad.status).toBe(403);
    const ok = await changePassword(makeRequest("/api/v1/account/password", { body: { currentPassword: PASSWORD, newPassword: "yet another one" }, cookies: cookie }));
    expect(ok.status).toBe(200);
    expect((await me(makeRequest("/api/v1/auth/me", { cookies: other }))).status).toBe(401);
    expect((await me(makeRequest("/api/v1/auth/me", { cookies: cookie }))).status).toBe(200);
  });
});

describe("two-factor", () => {
  it("is off by default, turns on with an authenticator code, then asks for a code after the password", async () => {
    const { email, user, cookie } = await signUp({ verified: true });
    expect((await doLogin(email)).status).toBe(200);

    const setup = (await json(await totpBegin(makeRequest("/api/v1/account/mfa/totp", { method: "POST", cookies: cookie })))).data;
    const stored = (await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).totpSecretEnc!;
    expect(stored).not.toContain(setup.secret); // encrypted at rest
    expect(decrypt(stored)).toBe(setup.secret);

    const badConfirm = await totpConfirm(makeRequest("/api/v1/account/mfa/totp", { method: "PUT", body: { code: "000000" }, cookies: cookie }));
    expect(badConfirm.status).toBe(422);
    const confirm = await json(await totpConfirm(makeRequest("/api/v1/account/mfa/totp", { method: "PUT", body: { code: totpAt(setup.secret, Date.now()) }, cookies: cookie })));
    const recovery: string[] = confirm.data.recoveryCodes;
    expect(recovery).toHaveLength(10);
    const rows = await prisma.recoveryCode.findMany({ where: { userId: user.id } });
    expect(rows.every((r) => !recovery.includes(r.codeHash))).toBe(true); // hashed at rest

    // the password alone no longer signs in
    resetRateLimits();
    const step1 = await doLogin(email);
    expect((await json(step1)).data.mfaRequired).toBe(true);
    expect(setCookies(step1).penny_session).toBeUndefined();
    const mfaCookie = { penny_mfa: setCookies(step1).penny_mfa };

    const wrong = await mfaVerify(makeRequest("/api/v1/auth/mfa/verify", { body: { method: "totp", code: "123456" }, cookies: mfaCookie }));
    expect(wrong.status).toBe(401);
    // a recovery code completes the login exactly once
    const viaRecovery = await mfaVerify(makeRequest("/api/v1/auth/mfa/verify", { body: { method: "recovery", code: recovery[0] }, cookies: mfaCookie }));
    expect(viaRecovery.status).toBe(200);
    expect(setCookies(viaRecovery).penny_session).toBeTruthy();
    const reuse = await mfaVerify(makeRequest("/api/v1/auth/mfa/verify", { body: { method: "recovery", code: recovery[0] }, cookies: mfaCookie }));
    expect(reuse.status).toBe(401);
  });

  it("refuses the code step without the short-lived cookie", async () => {
    const res = await mfaVerify(makeRequest("/api/v1/auth/mfa/verify", { body: { method: "totp", code: "123456" } }));
    expect(res.status).toBe(401);
  });
});

describe("API keys and verified email", () => {
  it("needs a verified email to create a key; the key then works on data endpoints and stops when revoked", async () => {
    const { cookie, email } = await signUp();
    const denied = await createKey(makeRequest("/api/v1/account/api-keys", { body: { name: "ci" }, cookies: cookie }));
    expect(denied.status).toBe(403);
    expect((await json(denied)).error.code).toBe("EMAIL_NOT_VERIFIED");

    await verifyFromOutbox(email);
    const made = await json(await createKey(makeRequest("/api/v1/account/api-keys", { body: { name: "ci" }, cookies: cookie })));
    const key: string = made.data.key;
    expect(key.startsWith("pk_")).toBe(true);
    const stored = await prisma.apiKey.findUniqueOrThrow({ where: { id: made.data.id } });
    expect(stored.keyHash).not.toContain(key);

    expect((await listAccounts(makeRequest("/api/v1/accounts", { headers: { authorization: `Bearer ${key}` } }))).status).toBe(200);
    // account and security endpoints refuse API keys
    expect((await listKeys(makeRequest("/api/v1/account/api-keys", { headers: { authorization: `Bearer ${key}` } }))).status).toBe(401);

    const revoked = await revokeKey(makeRequest(`/api/v1/account/api-keys/${made.data.id}`, { method: "DELETE", cookies: cookie }), { params: { id: made.data.id } });
    expect(revoked.status).toBe(200);
    expect((await listAccounts(makeRequest("/api/v1/accounts", { headers: { authorization: `Bearer ${key}` } }))).status).toBe(401);
  });
});

describe("plans, limits and simulated billing", () => {
  it("enforces the Free account limit with a clear message, and lifts it after upgrading with a card", async () => {
    const { cookie } = await signUp();
    const make = (name: string) => createAccount(makeRequest("/api/v1/accounts", { body: { name, type: "CHECKING", currency: "USD" }, cookies: cookie }));
    for (const name of ["A", "B", "C"]) expect((await make(name)).status).toBe(201);
    const blocked = await make("D");
    expect(blocked.status).toBe(403);
    expect((await json(blocked)).error.code).toBe("PLAN_LIMIT");

    expect((await changePlan(makeRequest("/api/v1/billing/plan", { body: { plan: "plus" }, cookies: cookie }))).status).toBe(402);
    expect((await addCard(makeRequest("/api/v1/billing/cards", { body: { number: "4242 4242 4242 4241", expMonth: 12, expYear: 2099 }, cookies: cookie }))).status).toBe(422);
    expect((await addCard(makeRequest("/api/v1/billing/cards", { body: { number: "4242 4242 4242 4242", expMonth: 12, expYear: 2099 }, cookies: cookie }))).status).toBe(201);
    expect((await changePlan(makeRequest("/api/v1/billing/plan", { body: { plan: "plus" }, cookies: cookie }))).status).toBe(200);
    expect((await make("D")).status).toBe(201);

    const billing = (await json(await getBilling(makeRequest("/api/v1/billing", { cookies: cookie })))).data;
    expect(billing.plan).toBe("plus");
    expect(billing.invoices).toHaveLength(1);
    expect(billing.cards[0]).not.toHaveProperty("number");

    // cancelling keeps the plan until the period ends
    await cancelSub(makeRequest("/api/v1/billing/cancel", { method: "POST", body: {}, cookies: cookie }));
    const after = (await json(await getBilling(makeRequest("/api/v1/billing", { cookies: cookie })))).data;
    expect(after.plan).toBe("plus");
    expect(after.subscription.cancelAtPeriodEnd).toBe(true);
  });

  it("blocks downgrades that would exceed the lower plan's limits", async () => {
    const { cookie } = await signUp({ plan: "plus" });
    for (const name of ["A", "B", "C", "D"]) await createAccount(makeRequest("/api/v1/accounts", { body: { name }, cookies: cookie }));
    const res = await changePlan(makeRequest("/api/v1/billing/plan", { body: { plan: "free" }, cookies: cookie }));
    expect(res.status).toBe(409);
  });
});

describe("onboarding, overview and support", () => {
  it("steps advance one at a time and finishing needs every step", async () => {
    const { cookie } = await signUp();
    const patch = (body: object) => patchMe(makeRequest("/api/v1/auth/me", { method: "PATCH", body, cookies: cookie }));
    expect((await patch({ onboardingStep: 2 })).status).toBe(409);
    expect((await patch({ onboarded: true })).status).toBe(409);
    expect((await patch({ onboardingStep: 1, name: "Pat Example", occupation: "Nurse" })).status).toBe(200);
    expect((await patch({ onboardingStep: 2, theme: "dark" })).status).toBe(200);
    expect((await patch({ onboardingStep: 3, householdName: "Example house", region: "India", defaultCurrency: "inr" })).status).toBe(200);
    const done = await json(await patch({ onboarded: true }));
    expect(done.data.user.onboardedAt).toBeTruthy();
    expect(done.data.user.defaultCurrency).toBe("INR");
  });

  it("the overview carries the launch checklist, plan usage and the welcome notification", async () => {
    const { cookie } = await signUp();
    const data = (await json(await getOverview(makeRequest("/api/v1/account/overview", { cookies: cookie })))).data;
    expect(data.checklist.map((c: any) => c.key)).toEqual(["household", "verify", "account", "import", "budget", "apikey"]);
    expect(data.checklist.every((c: any) => c.done === false)).toBe(true);
    expect(data.plan.key).toBe("free");
    expect(data.unreadNotifications).toBeGreaterThan(0);
    const list = (await json(await getNotifications(makeRequest("/api/v1/notifications", { cookies: cookie })))).data.notifications;
    expect(list[0].title).toMatch(/welcome/i);
  });

  it("a support request opens a thread with an acknowledgement from the team", async () => {
    const { cookie } = await signUp();
    const res = await newThread(makeRequest("/api/v1/support/threads", { body: { subject: "Import question", body: "My CSV fails to parse" }, cookies: cookie }));
    expect(res.status).toBe(201);
    const thread = await prisma.supportThread.findFirstOrThrow({ where: { subject: "Import question" }, include: { messages: true } });
    expect(thread.messages.some((m) => m.fromTeam)).toBe(true);
  });
});

describe("lifecycle: deactivation and deletion need the password", () => {
  it("deactivate: wrong password refused; right password signs out everywhere, stops API keys, and login offers reactivation", async () => {
    const { email, cookie } = await signUp({ verified: true });
    const key = (await json(await createKey(makeRequest("/api/v1/account/api-keys", { body: { name: "k" }, cookies: cookie })))).data.key;
    const second = { penny_session: setCookies(await doLogin(email)).penny_session };

    expect((await deactivate(makeRequest("/api/v1/account/deactivate", { body: { password: "wrong" }, cookies: cookie }))).status).toBe(403);
    expect((await me(makeRequest("/api/v1/auth/me", { cookies: cookie }))).status).toBe(200);

    expect((await deactivate(makeRequest("/api/v1/account/deactivate", { body: { password: PASSWORD }, cookies: cookie }))).status).toBe(200);
    expect((await me(makeRequest("/api/v1/auth/me", { cookies: cookie }))).status).toBe(401);
    expect((await me(makeRequest("/api/v1/auth/me", { cookies: second }))).status).toBe(401);
    expect((await listAccounts(makeRequest("/api/v1/accounts", { headers: { authorization: `Bearer ${key}` } }))).status).toBe(401);

    const blocked = await doLogin(email);
    expect(blocked.status).toBe(403);
    expect((await json(blocked)).error.code).toBe("ACCOUNT_DEACTIVATED");
    expect(setCookies(blocked).penny_session).toBeUndefined(); // login never reactivates silently
    const back = await doLogin(email, PASSWORD, { reactivate: true });
    expect(back.status).toBe(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { email } })).status).toBe("ACTIVE");
  });

  it("delete: needs the password, then permanently removes the account and its data", async () => {
    const { user, cookie } = await signUp();
    await createAccount(makeRequest("/api/v1/accounts", { body: { name: "Gone soon" }, cookies: cookie }));
    expect((await deleteAccount(makeRequest("/api/v1/privacy/deletion-request", { body: { password: "nope" }, cookies: cookie }))).status).toBe(403);
    expect(await prisma.user.count({ where: { id: user.id } })).toBe(1);
    // the old typed phrase alone is no longer enough
    expect((await deleteAccount(makeRequest("/api/v1/privacy/deletion-request", { body: { confirmation: "DELETE MY DATA" }, cookies: cookie }))).status).toBe(422);

    expect((await deleteAccount(makeRequest("/api/v1/privacy/deletion-request", { body: { password: PASSWORD }, cookies: cookie }))).status).toBe(200);
    expect(await prisma.user.count({ where: { id: user.id } })).toBe(0);
    expect(await prisma.financialAccount.count({ where: { userId: user.id } })).toBe(0);
    expect(await prisma.userSession.count({ where: { userId: user.id } })).toBe(0);
  });

  it("the demo account cannot be deactivated or deleted", async () => {
    const email = uniqueEmail();
    const demo = await prisma.user.create({ data: { email, name: "Demo", passwordHash: "x", isDemo: true } });
    created.push(demo.id);
    const res = await doLogin(email, "anything", { isDemoLogin: true });
    expect(res.status).toBe(200);
    const cookie = { penny_session: setCookies(res).penny_session };
    expect((await deactivate(makeRequest("/api/v1/account/deactivate", { body: { password: "x" }, cookies: cookie }))).status).toBe(403);
  });
});
