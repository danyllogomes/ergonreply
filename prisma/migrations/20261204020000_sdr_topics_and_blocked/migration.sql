-- SDR Reply: products and topics with their own information and approach,
-- and people the AI must never write to.
CREATE TABLE "SdrTopic" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "whenToUse" TEXT NOT NULL DEFAULT '',
    "info" TEXT NOT NULL DEFAULT '',
    "approach" TEXT NOT NULL DEFAULT '',
    "questions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "handoffMessage" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SdrTopic_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "SdrTopic_agentId_idx" ON "SdrTopic"("agentId");
ALTER TABLE "SdrTopic" ADD CONSTRAINT "SdrTopic_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "SdrAgent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Automation" ADD COLUMN "sdrTopicId" TEXT;
ALTER TABLE "Automation" ADD CONSTRAINT "Automation_sdrTopicId_fkey" FOREIGN KEY ("sdrTopicId") REFERENCES "SdrTopic"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "SdrConversation" ADD COLUMN "topicId" TEXT;
ALTER TABLE "SdrConversation" ADD CONSTRAINT "SdrConversation_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "SdrTopic"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Contact" ADD COLUMN "aiBlocked" BOOLEAN NOT NULL DEFAULT false;
