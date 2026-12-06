import test from "node:test";
import assert from "node:assert/strict";
import { readRawBody } from "../src/lib/http.js";
import {
  capDailyAppointmentLimit,
  businessDayRange,
  dateKeyInZone,
  dateTimeInZoneToUtc,
  getEffectiveBusinessHours,
  isBusinessWeekday,
  MAX_DAILY_APPOINTMENTS,
  parseDateKey,
  parseTime,
} from "../src/lib/booking.js";

test("preserves raw request bytes for webhook signature verification", async () => {
  const expected = Buffer.from('{"event":"payment.captured"}');
  const request = new Request("https://example.test/webhook", {
    method: "POST",
    body: expected,
  });

  const result = await readRawBody(request, expected.byteLength);
  assert.deepEqual(result.body, expected);
});

test("rejects oversized raw request bodies", async () => {
  const request = new Request("https://example.test/webhook", {
    method: "POST",
    body: "payload",
  });

  assert.deepEqual(await readRawBody(request, 4), {
    error: "Request is too large.",
    status: 413,
  });
});

test("parses only real business date keys", () => {
  assert.equal(parseDateKey("2026-10-26").toISOString(), "2026-10-26T00:00:00.000Z");
  assert.equal(parseDateKey("2026-02-30"), null);
  assert.equal(parseDateKey("26-10-2026"), null);
});

test("converts local appointment time to UTC for configured timezone", () => {
  const appointment = dateTimeInZoneToUtc("2026-10-26", "09:30", "Asia/Kolkata");
  assert.equal(appointment.toISOString(), "2026-10-26T04:00:00.000Z");
  assert.equal(dateKeyInZone(appointment, "Asia/Kolkata"), "2026-10-26");
});

test("uses timezone-aware business-day boundaries", () => {
  const range = businessDayRange("2026-10-26", "Asia/Kolkata");
  assert.equal(range.start.toISOString(), "2026-10-25T18:30:00.000Z");
  assert.equal(range.end.toISOString(), "2026-10-26T18:30:00.000Z");
});

test("validates 24-hour booking times", () => {
  assert.equal(parseTime("09:30"), 570);
  assert.equal(parseTime("24:00"), null);
  assert.equal(parseTime("9:30"), null);
});

test("caps daily appointments at 12 and keeps business hours within India time", () => {
  assert.equal(MAX_DAILY_APPOINTMENTS, 12);
  assert.equal(capDailyAppointmentLimit(20), 12);
  assert.equal(capDailyAppointmentLimit(8), 8);
  assert.equal(capDailyAppointmentLimit(-1), null);
  assert.deepEqual(getEffectiveBusinessHours("08:00", "18:00"), {
    opensAt: "09:00",
    closesAt: "17:00",
    openMinutes: 540,
    closeMinutes: 1020,
  });
  assert.deepEqual(getEffectiveBusinessHours("10:00", "16:00"), {
    opensAt: "10:00",
    closesAt: "16:00",
    openMinutes: 600,
    closeMinutes: 960,
  });
  assert.equal(getEffectiveBusinessHours("17:00", "18:00"), null);
});

test("allows weekdays and rejects weekends as business days", () => {
  assert.equal(isBusinessWeekday("2026-11-13"), true);
  assert.equal(isBusinessWeekday("2026-11-14"), false);
  assert.equal(isBusinessWeekday("2026-11-15"), false);
  assert.equal(isBusinessWeekday("invalid"), false);
});
