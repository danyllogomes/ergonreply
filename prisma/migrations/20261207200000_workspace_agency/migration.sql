-- An agency workspace may connect more than one Instagram account.
ALTER TABLE "Workspace" ADD COLUMN "isAgency" BOOLEAN NOT NULL DEFAULT false;

-- Workspaces that already hold several accounts keep them.
UPDATE "Workspace" w SET "isAgency" = true
WHERE (SELECT count(*) FROM "InstagramAccount" i WHERE i."workspaceId" = w.id) > 1;
