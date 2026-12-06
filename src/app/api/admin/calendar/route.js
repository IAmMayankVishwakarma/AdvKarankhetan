import { authorizeAdmin } from "@/lib/auth";
import {
  businessDayRange,
  capDailyAppointmentLimit,
  dateKeyInZone,
  dayRange,
  getBusinessSettings,
  getEffectiveBusinessHours,
  isBusinessWeekday,
  parseDateKey,
} from "@/lib/booking";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

function dateKey(date) {
  return date.toISOString().slice(0, 10);
}

export async function GET(request) {
  const { response } = await authorizeAdmin();
  if (response) return response;

  const url = new URL(request.url);
  const fromKey = url.searchParams.get("from");
  const toKey = url.searchParams.get("to");
  const from = parseDateKey(fromKey);
  const to = parseDateKey(toKey);
  if (
    !from ||
    !to ||
    to < from ||
    to.getTime() - from.getTime() > 41 * 86_400_000
  ) {
    return Response.json({ error: "Select a calendar range of up to 42 days." }, { status: 400 });
  }

  try {
    const settings = await getBusinessSettings(prisma);
    const businessRange = {
      start: businessDayRange(fromKey, settings.timeZone)?.start,
      end: businessDayRange(
        dateKey(new Date(to.getTime() + 86_400_000)),
        settings.timeZone,
      )?.start,
    };
    if (!businessRange.start || !businessRange.end) {
      return Response.json({ error: "Could not resolve the calendar range." }, { status: 400 });
    }

    const firstDay = dayRange(from).start;
    const lastDay = new Date(dayRange(to).start.getTime() + 86_400_000);
    const now = new Date();
    const [availabilityRows, holidays, bookings] = await Promise.all([
      prisma.dailyAvailability.findMany({
        where: { date: { gte: firstDay, lt: lastDay } },
      }),
      prisma.holiday.findMany({
        where: { date: { gte: firstDay, lt: lastDay } },
        select: { id: true, date: true, description: true },
      }),
      prisma.booking.findMany({
        where: {
          startsAt: { gte: businessRange.start, lt: businessRange.end },
          OR: [
            { status: "CONFIRMED" },
            { status: "PENDING_PAYMENT", paymentExpiresAt: { gt: now } },
          ],
        },
        select: { startsAt: true },
      }),
    ]);

    const availabilityByDate = new Map(
      availabilityRows.map((day) => [dateKey(day.date), day]),
    );
    const holidaysByDate = new Map(
      holidays.map((holiday) => [dateKey(holiday.date), holiday]),
    );
    const bookedCounts = new Map();
    for (const booking of bookings) {
      const key = dateKeyInZone(booking.startsAt, settings.timeZone);
      bookedCounts.set(key, (bookedCounts.get(key) ?? 0) + 1);
    }

    const days = [];
    for (
      let cursor = new Date(from);
      cursor <= to;
      cursor.setUTCDate(cursor.getUTCDate() + 1)
    ) {
      const key = dateKey(cursor);
      const override = availabilityByDate.get(key);
      const holiday = holidaysByDate.get(key) ?? null;
      const maxMeetings = capDailyAppointmentLimit(
        override?.maxMeetings ?? settings.defaultMaxMeetings,
      );
      const hours = getEffectiveBusinessHours(
        override?.opensAt ?? settings.defaultOpenTime,
        override?.closesAt ?? settings.defaultCloseTime,
      );
      if (maxMeetings === null || !hours) {
        throw new Error("Stored appointment settings are invalid.");
      }

      const bookedCount = bookedCounts.get(key) ?? 0;
      const isOpen = override?.isAvailable ?? true;
      days.push({
        date: key,
        bookedCount,
        maxMeetings,
        isOpen,
        opensAt: hours.opensAt,
        closesAt: hours.closesAt,
        available:
          isBusinessWeekday(key) &&
          isOpen &&
          !holiday &&
          bookedCount < maxMeetings,
        holiday,
      });
    }

    return Response.json(
      { days, timeZone: settings.timeZone },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to load admin appointment calendar:", error);
    return Response.json({ error: "Could not load the appointment calendar." }, { status: 500 });
  }
}
