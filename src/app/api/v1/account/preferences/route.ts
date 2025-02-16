import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db/prisma";
import { parseBody, requireUser } from "@/lib/api/guard";
import { handleApiError, successResponse } from "@/lib/api/response";

const schema = z.object({
  budgetAlerts: z.boolean().optional(),
  recurringBillsAlerts: z.boolean().optional(),
  largeExpenseAlerts: z.boolean().optional(),
  largeExpenseThreshold: z.number().positive().max(1_000_000).optional(),
});

const shape = (p: { budgetAlerts: boolean; recurringBillsAlerts: boolean; largeExpenseAlerts: boolean; largeExpenseThreshold: unknown }) => ({
  budgetAlerts: p.budgetAlerts,
  recurringBillsAlerts: p.recurringBillsAlerts,
  largeExpenseAlerts: p.largeExpenseAlerts,
  largeExpenseThreshold: Number(p.largeExpenseThreshold),
});

export async function GET(req: NextRequest) {
  try {
    const session = await requireUser(req, { allowApiKey: false });
    const prefs = await prisma.notificationPreference.upsert({ where: { userId: session.userId }, update: {}, create: { userId: session.userId } });
    return successResponse({ preferences: shape(prefs) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await requireUser(req, { allowApiKey: false });
    const input = await parseBody(req, schema);
    const prefs = await prisma.notificationPreference.upsert({ where: { userId: session.userId }, update: input, create: { userId: session.userId, ...input } });
    return successResponse({ preferences: shape(prefs) });
  } catch (err) {
    return handleApiError(err);
  }
}
