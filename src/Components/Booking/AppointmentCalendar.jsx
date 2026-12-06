"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  UsersRound,
} from "lucide-react";
import styles from "./AppointmentCalendar.module.css";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function todayInIndia() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function dateKey(date) {
  return date.toISOString().slice(0, 10);
}

function monthStart(dateKeyValue) {
  const date = new Date(`${dateKeyValue}T00:00:00.000Z`);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
}

function getCalendarDates(month) {
  const first = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), 1));
  const mondayOffset = (first.getUTCDay() + 6) % 7;
  first.setUTCDate(first.getUTCDate() - mondayOffset);
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(first);
    date.setUTCDate(first.getUTCDate() + index);
    return dateKey(date);
  });
}

function formatMonth(month) {
  return new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(month);
}

function formatCalendarDate(value, options = { dateStyle: "full" }) {
  return new Intl.DateTimeFormat("en-IN", {
    ...options,
    timeZone: "Asia/Kolkata",
  }).format(new Date(`${value}T12:00:00.000Z`));
}

function formatAppointmentTime(value, timeZone) {
  return new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: timeZone || "Asia/Kolkata",
  }).format(new Date(value));
}

function getDayStatus(day, date, today) {
  if (!day) return "Loading";
  if (date < today) return "Past";
  if (day.holiday) return "Holiday";
  const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
  if (weekday === 0 || weekday === 6) return "Weekend";
  if (!day.isOpen) return "Closed";
  if (day.bookedCount >= day.maxMeetings) return "Full";
  return "Open";
}

function capacityPercent(booked, limit) {
  if (limit === 0) return booked > 0 ? 100 : 0;
  return Math.min(100, (booked / limit) * 100);
}

export default function AppointmentCalendar({
  request,
  settings,
  onRefresh,
  onMessage,
  onError,
}) {
  const [today, setToday] = useState("");
  const [month, setMonth] = useState(null);
  const [selectedDate, setSelectedDate] = useState("");
  const [days, setDays] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [hasMoreAppointments, setHasMoreAppointments] = useState(false);
  const [capacity, setCapacity] = useState(settings.defaultMaxMeetings);
  const [holidayReason, setHolidayReason] = useState("");
  const [loadingCalendar, setLoadingCalendar] = useState(true);
  const [loadingAppointments, setLoadingAppointments] = useState(false);
  const [busy, setBusy] = useState(false);
  const [calendarError, setCalendarError] = useState("");

  useEffect(() => {
    const currentDate = todayInIndia();
    setToday(currentDate);
    setMonth(monthStart(currentDate));
    setSelectedDate(currentDate);
  }, []);

  const calendarDates = useMemo(
    () => (month ? getCalendarDates(month) : []),
    [month],
  );
  const firstDate = calendarDates[0];
  const lastDate = calendarDates[calendarDates.length - 1];
  const dayByDate = useMemo(
    () => new Map(days.map((day) => [day.date, day])),
    [days],
  );
  const selectedDay = dayByDate.get(selectedDate);
  const selectedHoliday = selectedDay?.holiday ?? null;
  const selectedStatus = getDayStatus(selectedDay, selectedDate, today);
  const selectedIsPast = Boolean(today && selectedDate < today);

  async function loadCalendar() {
    if (!firstDate || !lastDate) return;
    const query = new URLSearchParams({ from: firstDate, to: lastDate });
    const result = await request(`/api/admin/calendar?${query}`);
    setDays(result.days);
  }

  useEffect(() => {
    if (!firstDate || !lastDate) return undefined;
    let active = true;
    setLoadingCalendar(true);
    setCalendarError("");
    const query = new URLSearchParams({ from: firstDate, to: lastDate });
    request(`/api/admin/calendar?${query}`)
      .then((result) => {
        if (active) setDays(result.days);
      })
      .catch((loadError) => {
        if (active) setCalendarError(loadError.message);
      })
      .finally(() => {
        if (active) setLoadingCalendar(false);
      });
    return () => {
      active = false;
    };
  }, [firstDate, lastDate, request]);

  useEffect(() => {
    if (!selectedDate) return undefined;
    let active = true;
    setLoadingAppointments(true);
    request(`/api/admin/bookings?date=${encodeURIComponent(selectedDate)}`)
      .then((result) => {
        if (!active) return;
        setAppointments(result.bookings);
        setHasMoreAppointments(result.hasMore);
      })
      .catch((loadError) => {
        if (active) setCalendarError(loadError.message);
      })
      .finally(() => {
        if (active) setLoadingAppointments(false);
      });
    return () => {
      active = false;
    };
  }, [request, selectedDate]);

  useEffect(() => {
    if (!selectedDay) return;
    setCapacity(selectedDay.maxMeetings);
    setHolidayReason(selectedHoliday?.description ?? "");
  }, [selectedDate, selectedDay, selectedHoliday?.description]);

  function moveMonth(amount) {
    if (!month) return;
    const nextMonth = new Date(
      Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + amount, 1),
    );
    setMonth(nextMonth);
    setSelectedDate(dateKey(nextMonth));
  }

  function selectDate(date) {
    setSelectedDate(date);
    const dateMonth = monthStart(date);
    if (dateMonth.getTime() !== month?.getTime()) setMonth(dateMonth);
  }

  async function updateSelectedDate(body, successMessage) {
    if (!selectedDate || !selectedDay) return;
    setBusy(true);
    setCalendarError("");
    onError("");
    onMessage("");
    try {
      await request("/api/admin/availability", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: selectedDate,
          maxMeetings: capacity,
          opensAt: selectedDay.opensAt,
          closesAt: selectedDay.closesAt,
          isAvailable: selectedDay.isOpen,
          ...body,
        }),
      });
      await Promise.all([loadCalendar(), onRefresh()]);
      onMessage(successMessage);
    } catch (saveError) {
      setCalendarError(saveError.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveCapacity(event) {
    event.preventDefault();
    await updateSelectedDate(
      { maxMeetings: capacity },
      "Daily appointment limit saved.",
    );
  }

  async function toggleAvailability() {
    await updateSelectedDate(
      { isAvailable: !selectedDay.isOpen },
      selectedDay.isOpen ? "Bookings closed for this date." : "Bookings reopened for this date.",
    );
  }

  async function saveHoliday(event) {
    event.preventDefault();
    if (!selectedDate) return;
    setBusy(true);
    setCalendarError("");
    onError("");
    onMessage("");
    try {
      await request("/api/admin/holidays", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: selectedDate,
          description: holidayReason,
        }),
      });
      await Promise.all([loadCalendar(), onRefresh()]);
      onMessage(selectedHoliday ? "Holiday updated." : "Holiday added.");
    } catch (saveError) {
      setCalendarError(saveError.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeHoliday() {
    if (!selectedHoliday || !window.confirm("Remove this holiday?")) return;
    setBusy(true);
    setCalendarError("");
    onError("");
    onMessage("");
    try {
      await request(`/api/admin/holidays/${selectedHoliday.id}`, {
        method: "DELETE",
      });
      setHolidayReason("");
      await Promise.all([loadCalendar(), onRefresh()]);
      onMessage("Holiday removed.");
    } catch (deleteError) {
      setCalendarError(deleteError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.wrapper}>
      <header className={styles.intro}>
        <div>
          <span className={styles.eyebrow}>SCHEDULING</span>
          <h2>Appointment calendar</h2>
          <p>Review bookings, set daily limits, and add holidays from one view.</p>
        </div>
        <div className={styles.policy}>
          <span><Clock3 aria-hidden="true" size={16} /> 09:00–17:00 IST</span>
          <span><UsersRound aria-hidden="true" size={16} /> Up to 12 appointments/day</span>
        </div>
      </header>

      <div className={styles.calendarLayout}>
        <section aria-label="Appointment calendar month" className={styles.calendarPanel}>
          <div className={styles.monthToolbar}>
            <div>
              <span className={styles.eyebrow}>MONTH VIEW</span>
              <h3>{month ? formatMonth(month) : "Loading calendar"}</h3>
            </div>
            <div className={styles.monthActions}>
              <button
                aria-label="Go to today"
                className={styles.todayButton}
                disabled={!today}
                onClick={() => {
                  setMonth(monthStart(today));
                  setSelectedDate(today);
                }}
                type="button"
              >
                Today
              </button>
              <button
                aria-label="Previous month"
                className={styles.iconButton}
                disabled={!month}
                onClick={() => moveMonth(-1)}
                type="button"
              >
                <ChevronLeft aria-hidden="true" size={19} />
              </button>
              <button
                aria-label="Next month"
                className={styles.iconButton}
                disabled={!month}
                onClick={() => moveMonth(1)}
                type="button"
              >
                <ChevronRight aria-hidden="true" size={19} />
              </button>
            </div>
          </div>

          {calendarError && <p className={styles.error} role="alert">{calendarError}</p>}
          <div className={styles.calendarGrid} aria-busy={loadingCalendar}>
            {WEEKDAYS.map((day) => (
              <div aria-label={day} className={styles.weekday} key={day}>
                {day}
              </div>
            ))}
            {calendarDates.map((date) => {
              const day = dayByDate.get(date);
              const inMonth = date.slice(0, 7) === dateKey(month).slice(0, 7);
              const selected = date === selectedDate;
              const status = getDayStatus(day, date, today);
              return (
                <button
                  aria-label={`${formatCalendarDate(date)}: ${day?.bookedCount ?? 0} of ${day?.maxMeetings ?? 12} appointments, ${status}`}
                  aria-pressed={selected}
                  className={[
                    styles.day,
                    inMonth ? "" : styles.outsideMonth,
                    selected ? styles.selectedDay : "",
                    day?.holiday ? styles.holidayDay : "",
                    day?.available ? styles.availableDay : "",
                  ].filter(Boolean).join(" ")}
                  key={date}
                  onClick={() => selectDate(date)}
                  type="button"
                >
                  <span className={styles.dayNumber}>
                    {new Date(`${date}T00:00:00.000Z`).getUTCDate()}
                  </span>
                  {day?.holiday ? (
                    <span className={styles.holidayLabel}>Holiday</span>
                  ) : day?.bookedCount > 0 ? (
                    <span className={styles.bookingCount}>{day.bookedCount} booked</span>
                  ) : day?.available ? (
                    <span className={styles.openLabel}>Open</span>
                  ) : (
                    <span className={styles.emptyLabel}>{status}</span>
                  )}
                  {day?.bookedCount > 0 && (
                    <span
                      aria-hidden="true"
                      className={styles.capacityBar}
                      style={{
                        "--capacity-fill": `${capacityPercent(day.bookedCount, day.maxMeetings)}%`,
                      }}
                    />
                  )}
                </button>
              );
            })}
          </div>
          <div className={styles.legend} aria-label="Calendar legend">
            <span><i className={styles.legendOpen} /> Open for booking</span>
            <span><i className={styles.legendBooked} /> Has appointments</span>
            <span><i className={styles.legendHoliday} /> Holiday</span>
          </div>
        </section>

        <aside aria-label="Selected date details" className={styles.detailsPanel}>
          <div className={styles.selectedHeading}>
            <div className={styles.selectedIcon}>
              <CalendarDays aria-hidden="true" size={20} />
            </div>
            <div>
              <span className={styles.eyebrow}>SELECTED DATE</span>
              <h3>{selectedDate ? formatCalendarDate(selectedDate) : "Select a date"}</h3>
            </div>
          </div>

          <div className={`${styles.status} ${styles[`status${selectedStatus.replace(/\s/g, "")}`] || ""}`}>
            <span className={styles.statusDot} />
            {selectedStatus}
          </div>
          {selectedDay && (
            <div className={styles.capacitySummary}>
              <div className={styles.capacityHeading}>
                <strong>{selectedDay.bookedCount} <span>/ {selectedDay.maxMeetings}</span></strong>
                <span>appointments booked</span>
              </div>
              <div
                aria-label={`${selectedDay.bookedCount} of ${selectedDay.maxMeetings} appointments booked`}
                className={styles.progress}
                role="img"
              >
                <span
                  style={{
                  width: `${capacityPercent(selectedDay.bookedCount, selectedDay.maxMeetings)}%`,
                  }}
                />
              </div>
              <p>{selectedDay.opensAt}–{selectedDay.closesAt} · India Standard Time</p>
            </div>
          )}

          <div className={styles.appointmentSection}>
            <div className={styles.sectionHeading}>
              <h4>Appointments</h4>
              <span>{appointments.length}{hasMoreAppointments ? "+" : ""}</span>
            </div>
            {loadingAppointments ? (
              <p aria-live="polite" className={styles.emptyState}>Loading appointments…</p>
            ) : appointments.length === 0 ? (
              <p className={styles.emptyState}>No appointments for this date.</p>
            ) : (
              <div className={styles.appointmentList}>
                {appointments.map((appointment) => (
                  <article className={styles.appointment} key={appointment.id}>
                    <div className={styles.appointmentTime}>
                      {formatAppointmentTime(appointment.startsAt, appointment.timeZone)}
                    </div>
                    <div className={styles.appointmentInfo}>
                      <strong>{appointment.user.name}</strong>
                      <span>{appointment.service.name}</span>
                      <span>{appointment.user.email}</span>
                    </div>
                    <div className={styles.appointmentMeta}>
                      <span>{appointment.status.replaceAll("_", " ")}</span>
                      <span>{appointment.paymentStatus.replaceAll("_", " ")}</span>
                    </div>
                  </article>
                ))}
                {hasMoreAppointments && (
                  <p className={styles.moreNotice}>
                    Showing the latest 100. Use the Appointments section for other filters.
                  </p>
                )}
              </div>
            )}
          </div>

          <div className={styles.dateControls}>
            <div className={styles.sectionHeading}>
              <h4>Daily limit</h4>
              <span>Maximum 12</span>
            </div>
            <form className={styles.limitControl} onSubmit={saveCapacity}>
              <div className={styles.stepper} aria-label="Set daily appointment limit">
                <button
                  aria-label="Decrease daily limit"
                  disabled={busy || selectedIsPast || capacity <= 0}
                  onClick={() => setCapacity((value) => Math.max(0, value - 1))}
                  type="button"
                >
                  −
                </button>
                <strong>{capacity}</strong>
                <button
                  aria-label="Increase daily limit"
                  disabled={busy || selectedIsPast || capacity >= 12}
                  onClick={() => setCapacity((value) => Math.min(12, value + 1))}
                  type="button"
                >
                  +
                </button>
              </div>
              <button
                className={styles.saveButton}
                disabled={busy || !selectedDay || selectedIsPast || capacity === selectedDay?.maxMeetings}
                type="submit"
              >
                Save limit
              </button>
            </form>
            <button
              className={styles.closeButton}
              disabled={busy || !selectedDay || selectedIsPast}
              onClick={toggleAvailability}
              type="button"
            >
              {selectedDay?.isOpen ? "Close bookings for this day" : "Reopen bookings"}
            </button>
          </div>

          <form className={styles.holidayForm} onSubmit={saveHoliday}>
            <div className={styles.sectionHeading}>
              <h4>{selectedHoliday ? "Holiday / closure" : "Mark as holiday"}</h4>
              {selectedHoliday && <span>Saved</span>}
            </div>
            <label htmlFor="holiday-reason">Reason or holiday name</label>
            <textarea
              id="holiday-reason"
              maxLength={180}
              onChange={(event) => setHolidayReason(event.target.value)}
              placeholder="e.g. Public holiday"
              required
              rows={2}
              value={holidayReason}
            />
            <div className={styles.holidayActions}>
              <button
                className={styles.saveButton}
                disabled={busy || selectedIsPast || holidayReason.trim().length < 2}
                type="submit"
              >
                {selectedHoliday ? "Update holiday" : "Mark holiday"}
              </button>
              {selectedHoliday && (
                <button
                  className={styles.removeButton}
                  disabled={busy || selectedIsPast}
                  onClick={removeHoliday}
                  type="button"
                >
                  Remove
                </button>
              )}
            </div>
            {selectedIsPast && <p className={styles.pastNotice}>Past dates are view-only.</p>}
          </form>
        </aside>
      </div>

      <aside className={styles.googleNotice} aria-label="Google Calendar integration status">
        <CalendarDays aria-hidden="true" size={20} />
        <div>
          <strong>Google Calendar sync needs setup</strong>
          <p>
            This view shows appointments booked on this site. To include Google Calendar events,
            the Calendar ID and access type must be confirmed. An API key alone can only read a
            public calendar; private calendars need read-only OAuth access.
          </p>
        </div>
      </aside>
    </div>
  );
}
