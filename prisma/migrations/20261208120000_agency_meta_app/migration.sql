-- An agency may connect Instagram through its own Meta app instead of the
-- platform's. The credentials are stored encrypted, as JSON.
ALTER TABLE "Workspace" ADD COLUMN "ownMetaApp" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Workspace" ADD COLUMN "metaAppCredentials" TEXT;

-- Which app issued an account's token: its events arrive at that app's webhook.
ALTER TABLE "InstagramAccount" ADD COLUMN "ownMetaApp" BOOLEAN NOT NULL DEFAULT false;
