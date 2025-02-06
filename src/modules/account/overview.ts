import prisma from "@/lib/db/prisma";
import { PLANS, isPlanKey } from "@/lib/plans";
import { usageOf } from "@/modules/billing/limits";

export interface ChecklistItem {
  key: string;
  title: string;
  description: string;
  done: boolean;
  href: string;
}

/** The launch checklist shown in onboarding step 4 and on the dashboard. Each item is derived from real data. */
export async function getChecklist(userId: string): Promise<ChecklistItem[]> {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const [accounts, commits, budgets, keys] = await Promise.all([
    prisma.financialAccount.count({ where: { userId, isArchived: false } }),
    prisma.importBatch.count({ where: { userId, status: "COMMITTED" } }),
    prisma.budget.count({ where: { userId } }),
    prisma.apiKey.count({ where: { userId, revokedAt: null } }),
  ]);
  return [
    { key: "household", title: "Set up your household", description: "Base currency, region and household name.", done: user.onboardingStep >= 3, href: "/settings" },
    { key: "verify", title: "Verify your email", description: "Needed for API keys and emailed codes.", done: !!user.emailVerifiedAt, href: "/profile" },
    { key: "account", title: "Add an account", description: "A checking account, card or cash wallet.", done: accounts > 0, href: "/settings#accounts" },
    { key: "import", title: "Import a CSV statement", description: "Upload a statement downloaded from your bank.", done: commits > 0, href: "/imports" },
    { key: "budget", title: "Create a budget", description: "Set a monthly limit and get alerts.", done: budgets > 0, href: "/budgets" },
    { key: "apikey", title: "Create an API key", description: "Automate imports and exports.", done: keys > 0, href: "/security#api-keys" },
  ];
}

export async function getOverview(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const planKey = isPlanKey(user.plan) ? user.plan : "free";
  const [usage, checklist, unread, openThreads, activity] = await Promise.all([
    usageOf(userId),
    getChecklist(userId),
    prisma.notification.count({ where: { userId, readAt: null } }),
    prisma.supportThread.count({ where: { userId, status: "OPEN" } }),
    prisma.activityEvent.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 6 }),
  ]);
  return {
    plan: { key: planKey, name: PLANS[planKey].name, limits: PLANS[planKey].limits },
    usage,
    checklist,
    unreadNotifications: unread,
    openConversations: openThreads,
    activity: activity.map((a) => ({ id: a.id, action: a.action, detail: a.detail, createdAt: a.createdAt.toISOString() })),
  };
}
