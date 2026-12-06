import { authorizeAdmin } from "@/lib/auth";
import { rejectCrossOriginRequest } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { syncPendingGoogleCalendarBookings } from "@/lib/google-calendar";

export const runtime = "nodejs";

export async function POST(request) {
  const originError = rejectCrossOriginRequest(request);
  if (originError) return originError;

  const { response } = await authorizeAdmin();
  if (response) return response;

  try {
    const result = await syncPendingGoogleCalendarBookings(prisma);
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not retry Google Calendar sync:", error);
    return Response.json(
      { error: "Could not retry Calendar synchronization." },
      { status: 500 },
    );
  }
}
