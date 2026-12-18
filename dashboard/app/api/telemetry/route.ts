import { NextResponse } from "next/server";
import { getTelemetry } from "@/lib/telemetry";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const raw = Number(new URL(request.url).searchParams.get("minutes") ?? 30);
  const minutes = Math.min(1440, Math.max(5, Number.isFinite(raw) ? raw : 30));

  try {
    return NextResponse.json(await getTelemetry(minutes));
  } catch (err) {
    console.error(err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unknown error" },
      { status: 500 }
    );
  }
}
