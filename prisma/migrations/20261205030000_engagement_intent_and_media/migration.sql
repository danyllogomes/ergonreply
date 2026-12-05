ALTER TABLE "Contact" ADD COLUMN "intent" TEXT;
ALTER TABLE "Contact" ADD COLUMN "intentNote" TEXT;
ALTER TABLE "Contact" ADD COLUMN "intentAt" TIMESTAMP(3);
ALTER TABLE "ContactEvent" ADD COLUMN "attachment" TEXT;

CREATE TABLE "MessageMedia" (
    "messageId" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MessageMedia_pkey" PRIMARY KEY ("messageId")
);

-- Messages already recorded with no text were shares (reels, posts...):
-- mark them so they are not counted as written interest.
UPDATE "ContactEvent" SET "attachment" = 'unsupported' WHERE "kind" = 'message' AND "text" IS NULL;
