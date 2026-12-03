-- Email and password sign-in: a scrypt hash per user, the moment it last
-- changed (sessions issued before it are rejected), and an instance-level
-- administrator flag for the people who may create users and reset passwords.
ALTER TABLE "User" ADD COLUMN "passwordHash" TEXT;
ALTER TABLE "User" ADD COLUMN "passwordChangedAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "isAdmin" BOOLEAN NOT NULL DEFAULT false;
