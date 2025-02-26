# Penny user flow

Penny follows the "Rivet" flow (landing, public pages, sign up, verification, optional two-factor, 4-step onboarding,
dashboard, sections, settings, simulated billing, security, help, lifecycle) adapted to a personal finance product.
This file describes what is implemented and where it differs from the reference.

## Noun mapping
| Rivet | Penny |
|---|---|
| project | account and budget (add an account, create a budget) |
| workspace | household (name, base currency, region) |
| template / Explore | the public Explore page (what the workspace contains); no in-app template catalog |
| starter kit, deployments | dropped (no equivalent); replaced by CSV import and export |
| files | Import Statements (`/imports`) is the statement archive; no separate file store |
| analytics (API requests, latency) | Spending Analytics (existing); API request metrics are not recorded |
| messages / inbox | Messages: support conversations (`/messages`) |
| add-ons / Products | dropped; plans differ by usage limits instead of features |

## Flow
1. **Landing** `/`: static page for signed-out visitors (rewrite in `next.config.mjs`); Sign up and Log in buttons; links to every public page. Signed-in visitors go to `/dashboard`.
2. **Public pages** (static HTML in `public/landing`): `/explore`, `/pricing` (Free $0, Plus $6, Pro $15; buttons go to `/signup?plan=<key>`), `/about`, `/contact` (mailto form, nothing saved), `/docs` (quick start, configuration, authentication, API reference, deployment, testing). Each ends with Sign up / Log in.
3. **Sign up** `/signup`: name (optional), email, password (8+ characters, not a common password), reporting currency. A banner shows the plan chosen on Pricing. The account is created and signed in at once; a verification email is sent and does not block anything. A paid plan chosen at signup starts on that plan with a simulated card.
4. **Log in** `/login`: email and password, Forgot password, Sign up link, Google and GitHub buttons only when configured, demo workspace button. A deactivated account shows "Reactivate and log in" (login never reactivates silently). After login the user returns to the page first requested (`?next=`, same-site paths only), else the dashboard, else onboarding if unfinished.
5. **Email verification** `/verify-email?token=`: single-use link (24 h). A banner in the app lets the user resend. Verified email is required to create API keys and to turn on or receive emailed codes.
6. **Two-factor** `/verify-otp`: after a correct password when 2FA is on. Accepts an authenticator code, an emailed 6-digit code, or a recovery code. Turned on later in Security, never at signup. Failed attempts are limited to 5 per 10 minutes.
7. **OAuth**: Google and GitHub, only when `*_CLIENT_ID/SECRET` are set. OAuth users are marked verified. Not exercised in tests (needs real provider credentials).
8. **Password recovery** `/forgot-password`, `/reset-password?token=`: same response whether or not the email exists; 1 h single-use link; setting a new password signs the user out everywhere.
9. **Onboarding** `/onboarding` (forced until finished): 1 Profile (name, occupation), 2 Preferences (theme, alert choices), 3 Initial setup (household name, base currency, region), 4 Launch checklist (household, verify email, add an account, import a CSV, create a budget, create an API key). "Finish onboarding" goes to the dashboard. Progress is saved on the server; steps open one at a time and finishing needs step 3.
10. **Dashboard** `/dashboard`: existing financial overview plus notifications and conversations counts, quick actions, the Get started checklist, plan usage meters and recent activity.
11. **Sections**: Overview, Transactions, Import Statements, Spending Analytics, Budgets, Recurring Bills, Cash Flow Forecast, Finance Assistant (all existing), plus Notifications, Messages, Profile (details, connected accounts, activity history).
12. **Account**: Settings and Privacy (name, currency, language, time zone, theme, household, region, notifications, accounts, exports), Billing (plan, upgrade/downgrade, cancel or resume at period end, cards, invoices; **simulated**), Security (authenticator app + recovery codes, emailed codes, change password, sessions with revoke, API keys), Help and Support (searchable articles, ticket form that opens a Messages thread).
13. **Lifecycle**: Logout revokes the session and returns to `/login`. Deactivation (password) signs out everywhere, stops API keys, keeps data. Deletion (password) removes the account and all data permanently, no grace period.

## Rules
| Rule | Where it is enforced |
|---|---|
| Logged-out user on a protected page goes to login, then back | `src/middleware.ts` (cookie test) and `src/app/(app)/layout.tsx` (real session check), `?next=` |
| Unfinished onboarding redirects every page to `/onboarding` | `(app)/layout.tsx`; the demo workspace is exempt |
| Logged-in user on login/signup/recovery goes on | `(auth)/layout.tsx` |
| Unknown addresses go to dashboard (in) or login (out) | `src/app/[...rest]/page.tsx`; unknown `/api/*` stays a 404 |
| API keys and emailed codes need a verified email | `requireVerifiedEmail` in `modules/identity/service.ts` (key creation, enabling and sending codes); key requests also re-check at use |
| Destructive actions need the password | deactivate, delete, turn off 2FA, regenerate recovery codes, change password (`confirmIdentity`); the old typed phrase no longer deletes |

## Data model (migration `2_account_flow`, additive)
New columns on `users` (verification, status, plan, theme, household, region, occupation, onboarding step, TOTP, emailed codes) and new tables `auth_tokens`, `recovery_codes`, `user_sessions`, `api_keys`, `oauth_identities`, `subscriptions`, `payment_cards`, `invoices`, `notifications`, `support_threads`, `support_messages`, `activity_events`, `dev_emails`. Existing users are marked email-verified and given a Free subscription. Existing session cookies (no session id) stop working, so everyone logs in once after upgrading.

## Security notes
- Passwords: bcrypt cost 12. Verification, reset and code tokens, recovery codes and API keys are stored only as peppered SHA-256 hashes; the authenticator secret is AES-256-GCM encrypted.
- Sessions are server-side rows referenced by the signed cookie (HttpOnly, SameSite=Lax, Secure in production), so they can be listed and revoked. Deactivation, password reset and password change revoke them.
- CSRF: SameSite=Lax plus an Origin check on state-changing `/api` calls (middleware); Bearer-key calls are exempt.
- Rate limits (login by IP and email, signup, forgot, reset, 2FA, resend, support) are in process memory. That fits one instance; use a shared store before running several instances.
- Login and forgot-password do not reveal whether an email exists. Signup does say an email is taken (needed for a usable form).
- Mail: no provider is configured, so mail is logged and kept in `dev_emails` outside production; read it at `/dev/mail`. Nothing is sent.
- Billing is simulated: card numbers are checked (Luhn) and discarded; only brand, last four and expiry are stored.

## Plans and limits
| | Free | Plus ($6) | Pro ($15) |
|---|---|---|---|
| Accounts | 3 | 10 | unlimited |
| Budgets | 3 | 15 | unlimited |
| Imports per month | 5 | 30 | unlimited |
| API keys | 1 | 5 | 25 |
Limits are enforced when creating accounts, budgets, imports (each preview counts) and keys. Downgrades are refused while usage exceeds the lower plan. The demo user is not limited.

## Deviations from the reference
- Top-level routes (`/dashboard`, ...) instead of `/app/`, as before.
- Signup no longer creates default "Primary Checking" and "Cash Wallet" accounts; adding an account is a checklist item.
- No in-app Explore, Products, Projects, starter kits, deployments, request log or separate Files section (see mapping).
- Theme is saved to the account but the app UI is light only for now.
- Onboarding step 4 shows the checklist read-only (other pages are locked until onboarding ends); it is actionable on the dashboard.
- No authenticator QR image: the setup key and an `otpauth://` link are shown.
- No browser (Playwright) tests: Penny had no e2e setup. The flow and rules are covered by `tests/integration/account-flow.test.ts` (route handlers against a real database) and `tests/unit/account-rules.test.ts` (middleware, limits, crypto, TOTP).
- Plan "features" (assistant, forecast gating) are not locked; plans differ by limits only.

## Running the tests
`npm test` runs unit tests and the integration tests. Integration tests need a database: set `TEST_DATABASE_URL`. The account-flow suite refuses to run unless the database host is local; start one with `docker compose up -d db`, run `DATABASE_URL=<local url> npx prisma migrate deploy`, then `TEST_DATABASE_URL=<local url> DATABASE_URL=<local url> npm test`.
