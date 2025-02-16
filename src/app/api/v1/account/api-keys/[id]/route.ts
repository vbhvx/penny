import { NextRequest } from "next/server";
import { requireUser } from "@/lib/api/guard";
import { handleApiError, successResponse } from "@/lib/api/response";
import { revokeApiKey } from "@/modules/identity/apikeys";

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireUser(req, { allowApiKey: false });
    await revokeApiKey(session.userId, params.id);
    return successResponse({ revoked: true });
  } catch (err) {
    return handleApiError(err);
  }
}
