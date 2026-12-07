-- AlterTable
ALTER TABLE "Contact" ADD COLUMN     "adAt" TIMESTAMP(3),
ADD COLUMN     "adId" TEXT,
ADD COLUMN     "adMediaUrl" TEXT,
ADD COLUMN     "adRef" TEXT,
ADD COLUMN     "adTitle" TEXT,
ADD COLUMN     "crmSentAt" TIMESTAMP(3),
ADD COLUMN     "dealValue" DOUBLE PRECISION,
ADD COLUMN     "lostReason" TEXT,
ADD COLUMN     "phone" TEXT,
ADD COLUMN     "stage" TEXT NOT NULL DEFAULT 'NEW',
ADD COLUMN     "stageAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "ContactEvent" ADD COLUMN     "adId" TEXT;

-- AlterTable
ALTER TABLE "SdrAgent" ADD COLUMN     "askPhone" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "CrmIntegration" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "outboundUrl" TEXT NOT NULL DEFAULT '',
    "sendOn" TEXT[] DEFAULT ARRAY['QUALIFIED', 'NEEDS_HUMAN']::TEXT[],
    "secret" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CrmIntegration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CrmDelivery" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "contactId" TEXT,
    "direction" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "ok" BOOLEAN NOT NULL,
    "httpStatus" INTEGER,
    "payload" JSONB NOT NULL,
    "response" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CrmDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessNumbers" (
    "id" TEXT NOT NULL,
    "instagramAccountId" TEXT NOT NULL,
    "averageTicket" DOUBLE PRECISION,
    "marginPct" DOUBLE PRECISION,
    "maxCostPerClient" DOUBLE PRECISION,
    "currency" TEXT NOT NULL DEFAULT 'BRL',
    "numbersSlug" TEXT NOT NULL,
    "resultsSlug" TEXT NOT NULL,
    "datasetId" TEXT,
    "datasetToken" TEXT,
    "conversionsEnabled" BOOLEAN NOT NULL DEFAULT false,
    "updatedBy" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BusinessNumbers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConversionEvent" (
    "id" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "eventName" TEXT NOT NULL,
    "ok" BOOLEAN NOT NULL,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConversionEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdLoginSession" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accessToken" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "accounts" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdLoginSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdAccountLink" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "instagramAccountId" TEXT,
    "adAccountId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'BRL',
    "timezone" TEXT,
    "accessToken" TEXT NOT NULL,
    "tokenExpiresAt" TIMESTAMP(3),
    "connectedById" TEXT,
    "mode" TEXT NOT NULL DEFAULT 'RECOMMEND',
    "dailySpendCap" DOUBLE PRECISION,
    "maxIncreasePct" INTEGER NOT NULL DEFAULT 20,
    "autoCampaignIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "syncedAt" TIMESTAMP(3),
    "syncError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdAccountLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdObject" (
    "id" TEXT NOT NULL,
    "linkId" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "campaignId" TEXT,
    "adsetId" TEXT,
    "status" TEXT NOT NULL,
    "effectiveStatus" TEXT,
    "objective" TEXT,
    "destinationType" TEXT,
    "dailyBudget" DOUBLE PRECISION,
    "lifetimeBudget" DOUBLE PRECISION,
    "thumbnailUrl" TEXT,
    "instagramMediaId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdObject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdInsightDay" (
    "id" TEXT NOT NULL,
    "linkId" TEXT NOT NULL,
    "adId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "spend" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "reach" INTEGER NOT NULL DEFAULT 0,
    "frequency" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "linkClicks" INTEGER NOT NULL DEFAULT 0,
    "conversations" INTEGER NOT NULL DEFAULT 0,
    "leads" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "AdInsightDay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdRecommendation" (
    "id" TEXT NOT NULL,
    "linkId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "objectId" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "action" TEXT,
    "params" JSONB,
    "evidence" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),

    CONSTRAINT "AdRecommendation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdAction" (
    "id" TEXT NOT NULL,
    "linkId" TEXT NOT NULL,
    "recommendationId" TEXT,
    "objectId" TEXT NOT NULL,
    "objectName" TEXT,
    "action" TEXT NOT NULL,
    "before" JSONB NOT NULL,
    "after" JSONB NOT NULL,
    "actor" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "error" TEXT,
    "undoUntil" TIMESTAMP(3),
    "undoneAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdAction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CrmIntegration_workspaceId_key" ON "CrmIntegration"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "CrmIntegration_keyHash_key" ON "CrmIntegration"("keyHash");

-- CreateIndex
CREATE INDEX "CrmDelivery_workspaceId_createdAt_idx" ON "CrmDelivery"("workspaceId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessNumbers_instagramAccountId_key" ON "BusinessNumbers"("instagramAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessNumbers_numbersSlug_key" ON "BusinessNumbers"("numbersSlug");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessNumbers_resultsSlug_key" ON "BusinessNumbers"("resultsSlug");

-- CreateIndex
CREATE UNIQUE INDEX "ConversionEvent_contactId_eventName_key" ON "ConversionEvent"("contactId", "eventName");

-- CreateIndex
CREATE UNIQUE INDEX "AdAccountLink_workspaceId_adAccountId_key" ON "AdAccountLink"("workspaceId", "adAccountId");

-- CreateIndex
CREATE INDEX "AdObject_linkId_level_idx" ON "AdObject"("linkId", "level");

-- CreateIndex
CREATE INDEX "AdInsightDay_linkId_date_idx" ON "AdInsightDay"("linkId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "AdInsightDay_adId_date_key" ON "AdInsightDay"("adId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "AdRecommendation_key_key" ON "AdRecommendation"("key");

-- CreateIndex
CREATE INDEX "AdRecommendation_linkId_status_idx" ON "AdRecommendation"("linkId", "status");

-- CreateIndex
CREATE INDEX "AdAction_linkId_createdAt_idx" ON "AdAction"("linkId", "createdAt");

-- CreateIndex
CREATE INDEX "Contact_instagramAccountId_adId_idx" ON "Contact"("instagramAccountId", "adId");

-- CreateIndex
CREATE INDEX "Contact_workspaceId_stage_idx" ON "Contact"("workspaceId", "stage");

-- AddForeignKey
ALTER TABLE "CrmIntegration" ADD CONSTRAINT "CrmIntegration_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrmDelivery" ADD CONSTRAINT "CrmDelivery_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrmDelivery" ADD CONSTRAINT "CrmDelivery_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessNumbers" ADD CONSTRAINT "BusinessNumbers_instagramAccountId_fkey" FOREIGN KEY ("instagramAccountId") REFERENCES "InstagramAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConversionEvent" ADD CONSTRAINT "ConversionEvent_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdLoginSession" ADD CONSTRAINT "AdLoginSession_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdAccountLink" ADD CONSTRAINT "AdAccountLink_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdAccountLink" ADD CONSTRAINT "AdAccountLink_instagramAccountId_fkey" FOREIGN KEY ("instagramAccountId") REFERENCES "InstagramAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdObject" ADD CONSTRAINT "AdObject_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "AdAccountLink"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdInsightDay" ADD CONSTRAINT "AdInsightDay_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "AdAccountLink"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdRecommendation" ADD CONSTRAINT "AdRecommendation_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "AdAccountLink"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdAction" ADD CONSTRAINT "AdAction_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "AdAccountLink"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdAction" ADD CONSTRAINT "AdAction_recommendationId_fkey" FOREIGN KEY ("recommendationId") REFERENCES "AdRecommendation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

