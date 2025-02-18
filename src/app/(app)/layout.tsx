import { redirect } from "next/navigation";
import { getCurrentUser, currentPath } from "@/lib/auth/guard";

export const dynamic = "force-dynamic";

/**
 * Gate for every signed-in page: logged out goes to login (and comes back), and unfinished onboarding
 * sends every page to /onboarding. The demo workspace is pre-populated and skips onboarding.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(currentPath())}`);
  if (!user.onboardedAt && !user.isDemo) redirect("/onboarding");
  return <>{children}</>;
}
