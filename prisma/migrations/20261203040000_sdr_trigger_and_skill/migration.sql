-- SDR Reply: who starts it (a person, or every unanswered DM) and its skill.
ALTER TABLE "SdrAgent" ADD COLUMN "trigger" TEXT NOT NULL DEFAULT 'MANUAL';
ALTER TABLE "SdrAgent" ADD COLUMN "skill" TEXT NOT NULL DEFAULT '';
