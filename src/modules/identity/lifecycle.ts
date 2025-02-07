import { UserStatus } from "@prisma/client";
import prisma from "@/lib/db/prisma";
import { AppError } from "@/lib/api/errors";
import { PrivacyService } from "@/modules/privacy/service";
import { recordActivity } from "./events";
import { confirmIdentity, revokeAllSessions } from "./service";

async function assertNotDemo(userId: string) {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { isDemo: true } });
  if (u?.isDemo) throw new AppError("DEMO_LOCKED", "The demo account cannot be deactivated or deleted.", 403);
}

/** Password confirmed. Signs out everywhere and stops API keys (they check status); all data is kept. */
export async function deactivateAccount(userId: string, password: string) {
  await assertNotDemo(userId);
  await confirmIdentity(userId, password);
  await prisma.user.update({ where: { id: userId }, data: { status: UserStatus.DEACTIVATED, deactivatedAt: new Date() } });
  await revokeAllSessions(userId);
  await recordActivity(userId, "account.deactivated");
}

/** Password confirmed. Removes the account and everything it owns; there is no grace period. */
export async function deleteAccount(userId: string, password: string) {
  await assertNotDemo(userId);
  await confirmIdentity(userId, password);
  await PrivacyService.deleteUserData(userId);
}
