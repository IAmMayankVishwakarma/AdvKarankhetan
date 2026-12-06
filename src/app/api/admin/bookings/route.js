import { authorizeAdmin } from "@/lib/auth";
import { businessDayRange, getBusinessSettings, parseDateKey } from "@/lib/booking";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET(request) {
  const { response } = await authorizeAdmin();
  if (response) return response;
  const url = new URL(request.url);
  const status = url.searchParams.get("status");
  const paymentStatus = url.searchParams.get("paymentStatus");
  const search = url.searchParams.get("q")?.trim();
  const dateKey = url.searchParams.get("date");
  let dateFilter = {};
  if (dateKey !== null) {
    const date = parseDateKey(dateKey);
    if (!date) {
      return Response.json({ error: "Select a valid appointment date." }, { status: 400 });
    }
    try {
      const settings = await getBusinessSettings(prisma);
      const range = businessDayRange(dateKey, settings.timeZone);
      if (!range) {
        return Response.json({ error: "Could not resolve the appointment date." }, { status: 400 });
      }
      dateFilter = { startsAt: { gte: range.start, lt: range.end } };
    } catch (error) {
      console.error("Failed to resolve admin appointment date:", error);
      return Response.json({ error: "Could not load appointments." }, { status: 500 });
    }
  }
  const validStatuses = new Set(["PENDING_PAYMENT", "CONFIRMED", "CANCELLED", "COMPLETED", "PAYMENT_FAILED"]);
  try {
    const results = await prisma.booking.findMany({
      where: {
        ...dateFilter,
        ...(status && validStatuses.has(status) ? { status } : {}),
        ...(paymentStatus ? { paymentStatus } : {}),
        ...(search
          ? {
              user: {
                OR: [
                  { name: { contains: search } },
                  { email: { contains: search } },
                ],
              },
            }
          : {}),
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
        service: { select: { name: true, durationMinutes: true } },
        payment: {
          select: {
            status: true,
            amountMinorUnits: true,
            currency: true,
            provider: true,
            providerOrderId: true,
            providerPaymentId: true,
          },
        },
      },
      orderBy: { startsAt: "desc" },
      take: 101,
    });
    const bookings = results.slice(0, 100);
    return Response.json(
      { bookings, hasMore: results.length > 100 },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to load admin appointments:", error);
    return Response.json({ error: "Could not load appointments." }, { status: 500 });
  }
}
