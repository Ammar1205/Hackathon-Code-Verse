import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";

export async function GET() {
  const startedAt = Date.now();
  let dbStatus: "connected" | "unconfigured" | "error" = "unconfigured";

  if (process.env.MONGODB_URI && process.env.MONGODB_URI.trim()) {
    try {
      await connectDB();
      dbStatus = mongoose.connection.readyState === 1 ? "connected" : "error";
    } catch {
      dbStatus = "error";
    }
  }

  return NextResponse.json(
    {
      status: dbStatus === "error" ? "degraded" : "ok",
      service: "ozorko-saas",
      database: dbStatus,
      latencyMs: Date.now() - startedAt,
      timestamp: new Date().toISOString(),
    },
    { status: dbStatus === "error" ? 503 : 200 }
  );
}
