ALTER TABLE public."BusinessSetting"
  ADD COLUMN "googleCalendarAccountEmail" varchar(191),
  ADD COLUMN "googleCalendarRefreshTokenEncrypted" varchar(2048);

ALTER TABLE public."Booking"
  ADD COLUMN "googleCalendarSyncStatus" varchar(191) NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "googleCalendarSyncedAt" timestamp(3);
