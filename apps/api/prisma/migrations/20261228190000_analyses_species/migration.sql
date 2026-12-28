-- CreateEnum
CREATE TYPE "condition_status" AS ENUM ('healthy', 'symptom', 'unclear');

-- CreateEnum
CREATE TYPE "symptom" AS ENUM ('yellowing_lower_leaves', 'brown_tips', 'brown_spots', 'drooping', 'pale_or_bleached', 'pests_visible');

-- AlterTable
ALTER TABLE "plants" ADD COLUMN     "species_id" TEXT;

-- CreateTable
CREATE TABLE "species" (
    "id" TEXT NOT NULL,
    "scientific_name" TEXT NOT NULL,
    "common_name" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "species_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "analyses" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "photo_id" TEXT,
    "model" TEXT NOT NULL,
    "prompt_version" TEXT NOT NULL,
    "latency_ms" INTEGER,
    "is_plant" BOOLEAN NOT NULL,
    "candidates" JSONB NOT NULL,
    "top_confidence" DOUBLE PRECISION,
    "chosen_index" INTEGER,
    "condition_status" "condition_status" NOT NULL,
    -- Edited by hand: Prisma adds the default but not NOT NULL to a list column. Empty list, never NULL.
    "symptoms" "symptom"[] NOT NULL DEFAULT ARRAY[]::"symptom"[],
    "note" TEXT,
    "condition_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "analyses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "species_scientific_name_key" ON "species"("scientific_name");

-- CreateIndex
CREATE INDEX "analyses_photo_id_idx" ON "analyses"("photo_id");

-- CreateIndex
CREATE INDEX "analyses_user_id_created_at_idx" ON "analyses"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "plants_species_id_idx" ON "plants"("species_id");

-- AddForeignKey
ALTER TABLE "plants" ADD CONSTRAINT "plants_species_id_fkey" FOREIGN KEY ("species_id") REFERENCES "species"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "analyses" ADD CONSTRAINT "analyses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "analyses" ADD CONSTRAINT "analyses_photo_id_fkey" FOREIGN KEY ("photo_id") REFERENCES "plant_photos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

