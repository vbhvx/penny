import { NextRequest } from "next/server";
import { z } from "zod";
import { clientInfo } from "@/lib/auth/session";
import { setSessionCookie, parseBody } from "@/lib/api/guard";
import { successResponse, handleApiError } from "@/lib/api/response";
import { rateLimit } from "@/lib/rate-limit";
import { signUp } from "@/modules/identity/service";

const registerSchema = z.object({
  name: z.string().trim().max(100).optional(),
  email: z.string().trim().email("Invalid email address").max(254),
  password: z.string().min(1, "Password is required"),
  plan: z.string().optional(),
  defaultCurrency: z.string().length(3).default("USD"),
  timezone: z.string().max(64).default("UTC"),
});

export async function POST(req: NextRequest) {
  try {
    const info = clientInfo(req);
    rateLimit("signup-ip", info.ip || "unknown", 10, 3600);
    const data = await parseBody(req, registerSchema);
    const { user, token } = await signUp(data, info);
    return setSessionCookie(successResponse({ user }, 201), token);
  } catch (err) {
    return handleApiError(err);
  }
}
