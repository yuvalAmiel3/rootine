-- Rename instead of drop/add so existing data is kept.
ALTER TABLE "users" RENAME COLUMN "createdAt" TO "created_at";
