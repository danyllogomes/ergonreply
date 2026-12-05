-- When someone on the team last opened this person's conversation.
ALTER TABLE "Contact" ADD COLUMN "readAt" TIMESTAMP(3);
-- Everything that exists today counts as read: only what arrives from now on is new.
UPDATE "Contact" SET "readAt" = CURRENT_TIMESTAMP;
