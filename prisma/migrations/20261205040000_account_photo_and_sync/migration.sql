ALTER TABLE "InstagramAccount" ADD COLUMN "profilePictureUrl" TEXT;
ALTER TABLE "InstagramAccount" ADD COLUMN "syncStartedAt" TIMESTAMP(3);
ALTER TABLE "InstagramAccount" ADD COLUMN "syncedAt" TIMESTAMP(3);
