-- CreateEnum
CREATE TYPE "photo_source" AS ENUM ('identify', 'diary');

-- CreateTable
CREATE TABLE "plant_photos" (
    "id" TEXT NOT NULL,
    "plant_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "storage_key" TEXT NOT NULL,
    "source" "photo_source" NOT NULL,
    "taken_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plant_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "photo_uploads" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "consumed_at" TIMESTAMP(3),

    CONSTRAINT "photo_uploads_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "plant_photos_storage_key_key" ON "plant_photos"("storage_key");

-- CreateIndex
CREATE INDEX "plant_photos_plant_id_taken_at_idx" ON "plant_photos"("plant_id", "taken_at" DESC);

-- CreateIndex
CREATE INDEX "plant_photos_user_id_idx" ON "plant_photos"("user_id");

-- CreateIndex
CREATE INDEX "photo_uploads_user_id_created_at_idx" ON "photo_uploads"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "photo_uploads_session_id_created_at_idx" ON "photo_uploads"("session_id", "created_at");

-- CreateIndex
CREATE INDEX "photo_uploads_created_at_idx" ON "photo_uploads"("created_at");

-- AddForeignKey
ALTER TABLE "plant_photos" ADD CONSTRAINT "plant_photos_plant_id_fkey" FOREIGN KEY ("plant_id") REFERENCES "plants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plant_photos" ADD CONSTRAINT "plant_photos_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "photo_uploads" ADD CONSTRAINT "photo_uploads_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

