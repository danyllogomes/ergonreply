-- Settings that belong to the whole installation, such as the Claude API key.
CREATE TABLE "InstanceSetting" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "InstanceSetting_pkey" PRIMARY KEY ("key")
);
