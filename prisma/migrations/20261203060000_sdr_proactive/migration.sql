-- SDR Reply: what it knows about a lead before answering, and a proactive mode
-- (off by default) that follows up before Instagram's window closes and
-- answers comments that show buying intent.
ALTER TABLE "SdrAgent" ADD COLUMN "proactive" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "SdrAgent" ADD COLUMN "commentRepliesPerDay" INTEGER NOT NULL DEFAULT 20;
ALTER TABLE "SdrConversation" ADD COLUMN "brief" TEXT;
ALTER TABLE "SdrConversation" ADD COLUMN "briefAt" TIMESTAMP(3);
ALTER TABLE "SdrConversation" ADD COLUMN "nudgedAt" TIMESTAMP(3);
ALTER TABLE "SdrMessage" ADD COLUMN "origin" TEXT;
ALTER TABLE "ContactEvent" ADD COLUMN "text" TEXT;
ALTER TABLE "ContactEvent" ADD COLUMN "mediaId" TEXT;
