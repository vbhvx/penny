export interface HelpArticle {
  id: string;
  title: string;
  category: "Getting started" | "Imports" | "Budgets and forecasts" | "Account and security" | "Billing";
  body: string;
}

export const HELP_ARTICLES: HelpArticle[] = [
  { id: "first-import", category: "Getting started", title: "Import your first bank statement", body: "Download a CSV statement from your bank, open Import Statements, choose the account and upload the file. Penny previews every row, flags duplicates, and only saves the rows you commit. You can undo a committed import." },
  { id: "add-account", category: "Getting started", title: "Add an account", body: "Open Settings and Privacy, then Accounts, and choose Add account. Pick a type (checking, savings, card, cash), the currency and an optional opening balance. Plans limit how many accounts you can have; see Billing." },
  { id: "csv-formats", category: "Imports", title: "Which CSV formats work?", body: "Penny recognises common bank layouts (single amount column, or separate debit and credit columns). If your file is not recognised, map the date, description and amount columns in the preview step." },
  { id: "duplicates", category: "Imports", title: "How duplicate detection works", body: "Each row gets a fingerprint from its date, amount and description. Importing the same statement twice marks rows as confirmed duplicates and skips them. Probable duplicates are shown for your review." },
  { id: "categories", category: "Imports", title: "Fix a wrong category", body: "Open Transactions, select the transaction and choose a category. Penny remembers the merchant and applies your choice to future imports." },
  { id: "budgets", category: "Budgets and forecasts", title: "Create a budget", body: "Open Budgets and choose New budget. Set a limit and a period. Penny alerts you at 80 percent of the limit when budget alerts are on in Settings." },
  { id: "forecast", category: "Budgets and forecasts", title: "How the cash-flow forecast is calculated", body: "The forecast combines your balance, confirmed recurring bills and your average spending. It is deterministic: the same data always gives the same forecast." },
  { id: "recurring", category: "Budgets and forecasts", title: "Recurring bills", body: "Penny detects repeating payments in your history. Confirm the ones that are real and dismiss the rest. Confirmed bills feed the forecast." },
  { id: "verify-email", category: "Account and security", title: "Verify your email", body: "Use the link in the verification email, or choose Resend verification email from the banner at the top of the app. You need a verified email to create API keys and to turn on emailed sign-in codes." },
  { id: "2fa", category: "Account and security", title: "Turn on two-factor authentication", body: "Open Security. Add the setup key to an authenticator app, enter the code, and save your recovery codes. You can also turn on emailed codes once your email is verified." },
  { id: "recovery", category: "Account and security", title: "Lost your authenticator?", body: "On the two-factor screen choose Recovery code and enter one of the codes you saved. Each code works once. Regenerate a fresh set in Security afterwards." },
  { id: "forgot", category: "Account and security", title: "Reset a forgotten password", body: "Choose Forgot password on the login page and enter your email. The link works once, expires in an hour, and signs you out everywhere when you set a new password." },
  { id: "api-keys", category: "Account and security", title: "Use an API key", body: "Create a key in Security, then send Authorization: Bearer <key> with calls to /api/v1 endpoints such as /api/v1/imports/preview or /api/v1/exports/csv. Keys stop working when revoked or when the account is deactivated." },
  { id: "deactivate", category: "Account and security", title: "Deactivate or delete your account", body: "Deactivating signs you out everywhere and pauses API keys but keeps your data; log in again to reactivate. Deleting permanently removes your accounts, transactions and keys and cannot be undone. Both need your password." },
  { id: "plans", category: "Billing", title: "Plans and limits", body: "Free, Plus and Pro differ in how many accounts, budgets, monthly imports and API keys you can have. Billing in this build is simulated: no card is charged and no money moves." },
  { id: "cancel", category: "Billing", title: "Cancel or change your plan", body: "Open Billing. Upgrades apply immediately. Cancelling keeps the plan until the end of the period, then moves you to Free. You can resume before then." },
];

export function searchArticles(query: string): HelpArticle[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return HELP_ARTICLES;
  return HELP_ARTICLES.filter((a) => {
    const text = `${a.title} ${a.category} ${a.body}`.toLowerCase();
    return terms.every((t) => text.includes(t));
  });
}
