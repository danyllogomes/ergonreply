-- The SDR answers every new direct message and is proactive unless switched
-- off: neither is a choice a workspace has to make any more.
ALTER TABLE "SdrAgent" ALTER COLUMN "trigger" SET DEFAULT 'AUTO';
ALTER TABLE "SdrAgent" ALTER COLUMN "proactive" SET DEFAULT true;
UPDATE "SdrAgent" SET "trigger" = 'AUTO', "proactive" = true;
