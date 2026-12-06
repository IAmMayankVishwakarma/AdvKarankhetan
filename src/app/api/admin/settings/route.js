import { authorizeAdmin } from "@/lib/auth";
import {
  BUSINESS_CLOSE_TIME,
  BUSINESS_OPEN_TIME,
  BUSINESS_TIME_ZONE,
  MAX_DAILY_APPOINTMENTS,
  getBusinessSettings,
} from "@/lib/booking";
import { readJsonBody, rejectCrossOriginRequest } from "@/lib/http";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

function settingsResponse(settings) {
  return {
    settings: {
      timeZone: settings.timeZone,
      defaultMaxMeetings: settings.defaultMaxMeetings,
      defaultOpenTime: settings.defaultOpenTime,
      defaultCloseTime: settings.defaultCloseTime,
      cancellationHours: settings.cancellationHours,
      allowReschedule: settings.allowReschedule,
    },
    calendar: {
      connected: Boolean(settings.googleCalendarRefreshTokenEncrypted),
      accountEmail: settings.googleCalendarAccountEmail ?? null,
    },
  };
}

export async function GET() {
  const { response } = await authorizeAdmin();
  if (response) return response;
  try {
    const settings = await getBusinessSettings(prisma);
    return Response.json(settingsResponse(settings), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Failed to load business settings:", error);
    return Response.json({ error: "Could not load settings." }, { status: 500 });
  }
}

export async function PUT(request) {
  const originError = rejectCrossOriginRequest(request);
  if (originError) return originError;
  const { user, response } = await authorizeAdmin();
  if (response) return response;
  const parsed = await readJsonBody(request, 8192);
  if (parsed.error) return Response.json({ error: parsed.error }, { status: parsed.status });
  const body = parsed.body;
  const timeZone = typeof body?.timeZone === "string" ? body.timeZone.trim() : "";
  if (
    timeZone !== BUSINESS_TIME_ZONE ||
    body.defaultOpenTime !== BUSINESS_OPEN_TIME ||
    body.defaultCloseTime !== BUSINESS_CLOSE_TIME ||
    !Number.isSafeInteger(body.defaultMaxMeetings) ||
    body.defaultMaxMeetings < 0 ||
    body.defaultMaxMeetings > MAX_DAILY_APPOINTMENTS ||
    !Number.isSafeInteger(body.cancellationHours) ||
    body.cancellationHours < 0 ||
    body.cancellationHours > 720 ||
    typeof body.allowReschedule !== "boolean"
  ) {
    return Response.json({ error: "Use India Standard Time, 09:00–17:00, and a daily limit up to 12." }, { status: 400 });
  }
  try {
    await getBusinessSettings(prisma);
    const settings = await prisma.$transaction(async (tx) => {
      const saved = await tx.businessSetting.update({
        where: { id: "default" },
        data: {
          timeZone,
          defaultMaxMeetings: body.defaultMaxMeetings,
          defaultOpenTime: body.defaultOpenTime,
          defaultCloseTime: body.defaultCloseTime,
          cancellationHours: body.cancellationHours,
          allowReschedule: body.allowReschedule,
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: "BUSINESS_SETTINGS_UPDATED",
          targetType: "BusinessSetting",
          targetId: "default",
        },
      });
      return saved;
    });
    return Response.json(settingsResponse(settings));
  } catch (error) {
    console.error("Failed to update business settings:", error);
    return Response.json({ error: "Could not save settings." }, { status: 500 });
  }
}
