-- CreateTable
CREATE TABLE "identification_usage" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "identification_usage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "identification_usage_user_id_created_at_idx" ON "identification_usage"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "identification_usage_session_id_created_at_idx" ON "identification_usage"("session_id", "created_at");

-- CreateIndex
CREATE INDEX "identification_usage_created_at_idx" ON "identification_usage"("created_at");

-- AddForeignKey
ALTER TABLE "identification_usage" ADD CONSTRAINT "identification_usage_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

