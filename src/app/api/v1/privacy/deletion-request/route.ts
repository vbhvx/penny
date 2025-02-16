import { NextRequest } from "next/server";
import { z } from "zod";
import { clearSessionCookie, parseBody, requireUser } from "@/lib/api/guard";
import { handleApiError, successResponse } from "@/lib/api/response";
import { deleteAccount } from "@/modules/identity/lifecycle";

/** Permanent deletion. The password (or, for accounts without one, the email address) must be confirmed. */
export async function POST(req: NextRequest) {
  try {
    const session = await requireUser(req, { allowApiKey: false });
    const { password } = await parseBody(req, z.object({ password: z.string().min(1).max(254) }));
    await deleteAccount(session.userId, password);
    return clearSessionCookie(successResponse({ message: "Account and all associated financial records permanently deleted" }));
  } catch (err) {
    return handleApiError(err);
  }
}
