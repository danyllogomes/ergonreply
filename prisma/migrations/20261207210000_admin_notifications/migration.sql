-- What the instance administrators are told about, e.g. someone wanting to buy.
CREATE TABLE "AdminNotification" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "userId" TEXT,
    "userEmail" TEXT,
    "workspaceId" TEXT,
    "workspaceName" TEXT,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AdminNotification_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AdminNotification_createdAt_idx" ON "AdminNotification"("createdAt");
