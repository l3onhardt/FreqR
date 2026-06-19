/*
  Warnings:

  - You are about to drop the `netease_auth` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "netease_auth" DROP CONSTRAINT "netease_auth_user_id_fkey";

-- AlterTable
ALTER TABLE "play_history" ADD COLUMN     "encrypted_id" TEXT,
ADD COLUMN     "failure_reason" TEXT,
ADD COLUMN     "original_id" TEXT,
ADD COLUMN     "session_id" TEXT,
ADD COLUMN     "source" TEXT,
ADD COLUMN     "user_requested" BOOLEAN NOT NULL DEFAULT false;

-- DropTable
DROP TABLE "netease_auth";

-- CreateTable
CREATE TABLE "radio_sessions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "mood" TEXT,
    "quiet" BOOLEAN NOT NULL DEFAULT false,
    "current_track" JSONB,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMP(3),
    "last_active_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "radio_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "play_queue" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "reason" TEXT,
    "track" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "play_queue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "radio_events" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "replayable" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "radio_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "failed_tracks" (
    "original_id" TEXT NOT NULL,
    "encrypted_id" TEXT,
    "title" TEXT,
    "artist" TEXT,
    "reason" TEXT NOT NULL,
    "failed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "retry_after" TIMESTAMP(3),

    CONSTRAINT "failed_tracks_pkey" PRIMARY KEY ("original_id")
);

-- CreateTable
CREATE TABLE "user_preferences" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "quiet" BOOLEAN NOT NULL DEFAULT false,
    "preferred_dj_style" TEXT,
    "preferred_language" TEXT,
    "explicit_dislikes" JSONB,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_preferences_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "radio_sessions_user_id_last_active_at_idx" ON "radio_sessions"("user_id", "last_active_at");

-- CreateIndex
CREATE UNIQUE INDEX "play_queue_session_id_position_key" ON "play_queue"("session_id", "position");

-- CreateIndex
CREATE INDEX "radio_events_session_id_created_at_idx" ON "radio_events"("session_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "user_preferences_user_id_key" ON "user_preferences"("user_id");

-- CreateIndex
CREATE INDEX "play_history_session_id_played_at_idx" ON "play_history"("session_id", "played_at");

-- AddForeignKey
ALTER TABLE "radio_sessions" ADD CONSTRAINT "radio_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "play_queue" ADD CONSTRAINT "play_queue_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "radio_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "radio_events" ADD CONSTRAINT "radio_events_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "radio_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
