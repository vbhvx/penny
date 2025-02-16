import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db/prisma";
import { AppError } from "@/lib/api/errors";
import { parseBody, requireUser } from "@/lib/api/guard";
import { handleApiError, successResponse } from "@/lib/api/response";
import { recordActivity } from "@/modules/identity/events";

const profileSelect = {
  id: true,
  email: true,
  name: true,
  defaultCurrency: true,
  locale: true,
  timezone: true,
  isDemo: true,
  onboardedAt: true,
  onboardingStep: true,
  emailVerifiedAt: true,
  plan: true,
  theme: true,
  householdName: true,
  region: true,
  occupation: true,
  passwordSet: true,
  totpEnabledAt: true,
  emailOtpEnabled: true,
  createdAt: true,
} as const;

const updateProfileSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100).optional(),
  defaultCurrency: z.string().length(3).transform((c) => c.toUpperCase()).optional(),
  timezone: z.string().min(1).max(64).optional(),
  locale: z.string().min(2).max(16).optional(),
  theme: z.enum(["system", "light", "dark"]).optional(),
  householdName: z.string().trim().max(100).optional(),
  region: z.string().trim().max(60).optional(),
  occupation: z.string().trim().max(100).optional(),
  /** Number of onboarding steps completed so far. Can advance one step at a time. */
  onboardingStep: z.number().int().min(0).max(3).optional(),
  onboarded: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  try {
    const session = await requireUser(req);
    const user = await prisma.user.findUnique({ where: { id: session.userId }, select: profileSelect });
    if (!user) throw new AppError("NOT_FOUND", "User not found", 404);
    return successResponse({ user });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await requireUser(req, { allowApiKey: false });
    const input = await parseBody(req, updateProfileSchema);
    const current = await prisma.user.findUnique({ where: { id: session.userId }, select: { onboardedAt: true, onboardingStep: true, isDemo: true } });
    if (!current) throw new AppError("NOT_FOUND", "User not found", 404);

    if (input.onboardingStep !== undefined && !current.onboardedAt && input.onboardingStep > current.onboardingStep + 1) {
      throw new AppError("STEP_LOCKED", "Finish the earlier steps first.", 409);
    }
    if (input.onboarded && !current.onboardedAt && !current.isDemo && current.onboardingStep < 3) {
      throw new AppError("STEP_LOCKED", "Finish every setup step before launching.", 409);
    }

    const { onboarded, onboardingStep, ...fields } = input;
    const user = await prisma.user.update({
      where: { id: session.userId },
      data: {
        ...fields,
        ...(onboardingStep !== undefined && !current.onboardedAt ? { onboardingStep: Math.max(onboardingStep, current.onboardingStep) } : {}),
        ...(onboarded && !current.onboardedAt ? { onboardedAt: new Date() } : {}),
      },
      select: profileSelect,
    });
    if (onboarded && !current.onboardedAt) await recordActivity(session.userId, "onboarding.finished");
    return successResponse({ user });
  } catch (err) {
    return handleApiError(err);
  }
}
