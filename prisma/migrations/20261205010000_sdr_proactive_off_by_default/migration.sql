-- A newly connected account starts with everything off: the SDR itself
-- already did, and now its proactive mode does too.
ALTER TABLE "SdrAgent" ALTER COLUMN "proactive" SET DEFAULT false;
