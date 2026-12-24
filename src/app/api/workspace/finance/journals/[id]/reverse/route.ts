import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { handleApiError, HttpError, requireOrgAdminWithModule } from "@/lib/tenant";
import { journalReversalSchema } from "@/lib/validators-stage4";
import { reverseJournalEntry } from "@/services/finance.service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireOrgAdminWithModule(["transactions", "chart_of_accounts"]);
    await connectDB();

    const { id } = await context.params;
    const body = await request.json();
    const parsed = journalReversalSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Provide a reversal reason.",
        "VALIDATION_ERROR"
      );
    }

    const reversal = await reverseJournalEntry(ctx, id, parsed.data.reason);
    return NextResponse.json(
      {
        reversal: {
          id: reversal._id.toString(),
          referenceNumber: reversal.referenceNumber,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
