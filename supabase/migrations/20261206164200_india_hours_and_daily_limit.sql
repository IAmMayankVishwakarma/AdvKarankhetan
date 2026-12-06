ALTER TABLE public."BusinessSetting"
  ALTER COLUMN "defaultMaxMeetings" SET DEFAULT 12;

UPDATE public."BusinessSetting"
SET
  "timeZone" = 'Asia/Kolkata',
  "defaultMaxMeetings" = 12,
  "defaultOpenTime" = '09:00',
  "defaultCloseTime" = '17:00',
  "updatedAt" = CURRENT_TIMESTAMP(3)
WHERE "id" = 'default';

UPDATE public."DailyAvailability"
SET "maxMeetings" = 12
WHERE "maxMeetings" > 12;

ALTER TABLE public."BusinessSetting"
  DROP CONSTRAINT "BusinessSetting_defaultMaxMeetings_check",
  ADD CONSTRAINT "BusinessSetting_defaultMaxMeetings_check"
    CHECK ("defaultMaxMeetings" >= 0 AND "defaultMaxMeetings" <= 12),
  ADD CONSTRAINT "BusinessSetting_india_hours_check"
    CHECK (
      "timeZone" = 'Asia/Kolkata'
      AND "defaultOpenTime" = '09:00'
      AND "defaultCloseTime" = '17:00'
    );

ALTER TABLE public."DailyAvailability"
  DROP CONSTRAINT "DailyAvailability_maxMeetings_check",
  ADD CONSTRAINT "DailyAvailability_maxMeetings_check"
    CHECK ("maxMeetings" >= 0 AND "maxMeetings" <= 12);
