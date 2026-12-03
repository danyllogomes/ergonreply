-- SDR Reply no longer drafts replies for approval: it sends, or a person
-- takes the conversation over. Replies left waiting are dropped, not sent late.
ALTER TABLE "SdrAgent" ALTER COLUMN "mode" SET DEFAULT 'AUTO';
UPDATE "SdrAgent" SET "mode" = 'AUTO';
UPDATE "SdrMessage" SET "status" = 'DISCARDED' WHERE "status" = 'DRAFT';
