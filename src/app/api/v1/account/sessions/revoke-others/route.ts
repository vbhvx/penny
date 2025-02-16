import { NextRequest } from "next/server";
import { requireUser } from "@/lib/api/guard";
import { handleApiError, successResponse } from "@/lib/api/response";
import { recordActivity } from "@/modules/identity/events";
import { revokeAllSessions } from "@/modules/identity/service";

export async function POST(req: NextRequest) {
  try {
    const session = await requireUser(req, { allowApiKey: false });
    await revokeAllSessions(session.userId, session.sid);
    await recordActivity(session.userId, "session.revoked_others");
    return successResponse({ revoked: true });
  } catch (err) {
    return handleApiError(err);
  }
}
