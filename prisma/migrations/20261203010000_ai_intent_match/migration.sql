-- Lets a campaign also answer comments that ask for the offer without the keyword.
ALTER TABLE "Automation" ADD COLUMN "aiIntentMatch" BOOLEAN NOT NULL DEFAULT false;
