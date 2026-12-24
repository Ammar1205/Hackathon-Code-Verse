import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { handleApiError, HttpError } from "@/lib/tenant";
import { checkRateLimit } from "@/lib/rate-limit";
import { publicOrderSubmitSchema } from "@/lib/validators-stage2";
import { submitPublicCustomerOrder } from "@/services/digital-menu.service";

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;

    // Basic IP + slug rate limiting (12 submissions per 5 minutes)
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "local";
    const rl = checkRateLimit(`qr:${slug}:${ip}`, 12, 5 * 60 * 1000);
    if (!rl.allowed) {
      throw new HttpError(
        429,
        `Too many order attempts. Please wait ${rl.retryAfterSec}s before trying again.`,
        "RATE_LIMITED"
      );
    }

    const body = await request.json();
    const parsed = publicOrderSubmitSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid order details.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const result = await submitPublicCustomerOrder(slug, parsed.data);
    return NextResponse.json(result, { status: result.deduplicated ? 200 : 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
