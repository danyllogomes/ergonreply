-- Answers a qualifying question can be given with a tap: one list of
-- options per question, in the order of "questions".
ALTER TABLE "SdrAgent" ADD COLUMN "questionOptions" JSONB NOT NULL DEFAULT '[]';
-- The options sent under an SDR message, as quick replies.
ALTER TABLE "SdrMessage" ADD COLUMN "quickReplies" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
