-- AlterEnum
ALTER TYPE "LeagueMailCategory" ADD VALUE IF NOT EXISTS 'SEASON_AWARDS';
ALTER TYPE "LeagueMailCategory" ADD VALUE IF NOT EXISTS 'AUTO_SUB';
ALTER TYPE "LeagueMailCategory" ADD VALUE IF NOT EXISTS 'WAIVER_SIGNED';
ALTER TYPE "LeagueMailCategory" ADD VALUE IF NOT EXISTS 'PLAYOFF_UPDATE';

-- AlterEnum
ALTER TYPE "TransferStatus" ADD VALUE IF NOT EXISTS 'COUNTERED';

-- CreateEnum
CREATE TYPE "MatchStage" AS ENUM ('REGULAR', 'PLAYOFF_QF', 'PLAYOFF_SF', 'PLAYOFF_FINAL');

-- CreateEnum
CREATE TYPE "SeasonPhase" AS ENUM ('REGULAR', 'PLAYOFFS', 'COMPLETED');

-- CreateEnum
CREATE TYPE "TacticalPlan" AS ENUM ('BALANCED', 'FAST_PACE', 'LOCKDOWN_DEFENSE', 'PERIMETER_SHOOTING', 'SHORT_ROTATION');

-- CreateEnum
CREATE TYPE "TrainingFocus" AS ENUM ('OFFENSE', 'DEFENSE', 'PLAYMAKING', 'REBOUNDING', 'ATHLETICISM', 'IQ');

-- CreateEnum
CREATE TYPE "SeasonAwardType" AS ENUM ('MVP', 'DPOY', 'MIP', 'ROY', 'ALL_LEAGUE_PG', 'ALL_LEAGUE_SG', 'ALL_LEAGUE_SF', 'ALL_LEAGUE_PF', 'ALL_LEAGUE_C');

-- CreateEnum
CREATE TYPE "WaiverClaimStatus" AS ENUM ('PENDING', 'AWARDED', 'OUTBID', 'CANCELLED');

-- AlterTable: leagues
ALTER TABLE "leagues" ADD COLUMN IF NOT EXISTS "rules_config_json" JSONB;

-- AlterTable: seasons
ALTER TABLE "seasons" ADD COLUMN IF NOT EXISTS "phase" "SeasonPhase" NOT NULL DEFAULT 'REGULAR';
ALTER TABLE "seasons" ADD COLUMN IF NOT EXISTS "champion_team_id" TEXT;

-- AlterTable: league_teams
ALTER TABLE "league_teams" ADD COLUMN IF NOT EXISTS "tactical_plan" "TacticalPlan" NOT NULL DEFAULT 'BALANCED';

-- AlterTable: player_instances
ALTER TABLE "player_instances" ADD COLUMN IF NOT EXISTS "training_focus" "TrainingFocus";
ALTER TABLE "player_instances" ADD COLUMN IF NOT EXISTS "training_assigned_at" TIMESTAMP(3);
ALTER TABLE "player_instances" ADD COLUMN IF NOT EXISTS "season_start_price_millions" DOUBLE PRECISION;
ALTER TABLE "player_instances" ADD COLUMN IF NOT EXISTS "season_start_overall" INTEGER;

-- AlterTable: lineups
ALTER TABLE "lineups" ADD COLUMN IF NOT EXISTS "backup_pg_player_id" TEXT;
ALTER TABLE "lineups" ADD COLUMN IF NOT EXISTS "backup_sg_player_id" TEXT;
ALTER TABLE "lineups" ADD COLUMN IF NOT EXISTS "backup_sf_player_id" TEXT;
ALTER TABLE "lineups" ADD COLUMN IF NOT EXISTS "backup_pf_player_id" TEXT;
ALTER TABLE "lineups" ADD COLUMN IF NOT EXISTS "backup_c_player_id" TEXT;
ALTER TABLE "lineups" ADD COLUMN IF NOT EXISTS "auto_sub_log_json" JSONB;

-- AlterTable: matches
ALTER TABLE "matches" ADD COLUMN IF NOT EXISTS "stage" "MatchStage" NOT NULL DEFAULT 'REGULAR';
ALTER TABLE "matches" ADD COLUMN IF NOT EXISTS "bracket_slot" INTEGER;

-- AlterTable: transfer_offers
ALTER TABLE "transfer_offers" ADD COLUMN IF NOT EXISTS "parent_offer_id" TEXT;
ALTER TABLE "transfer_offers" ADD COLUMN IF NOT EXISTS "counter_chain_depth" INTEGER NOT NULL DEFAULT 0;

-- CreateTable: season_awards
CREATE TABLE "season_awards" (
    "id" TEXT NOT NULL,
    "league_id" TEXT NOT NULL,
    "season_id" TEXT NOT NULL,
    "award_type" "SeasonAwardType" NOT NULL,
    "player_instance_id" TEXT NOT NULL,
    "league_team_id" TEXT NOT NULL,
    "metric_value" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "summary" TEXT NOT NULL,
    "reward_millions" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "season_awards_pkey" PRIMARY KEY ("id")
);

-- CreateTable: free_agents
CREATE TABLE "free_agents" (
    "id" TEXT NOT NULL,
    "league_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "initials" TEXT NOT NULL,
    "position" "Position" NOT NULL,
    "role" "PlayerRole" NOT NULL,
    "age" INTEGER NOT NULL,
    "price_millions" DOUBLE PRECISION NOT NULL,
    "overall_rating" INTEGER NOT NULL,
    "offense" INTEGER NOT NULL,
    "defense" INTEGER NOT NULL,
    "playmaking" INTEGER NOT NULL,
    "rebounding" INTEGER NOT NULL,
    "athleticism" INTEGER NOT NULL,
    "iq" INTEGER NOT NULL,
    "source_player_instance_id" TEXT,
    "is_signed" BOOLEAN NOT NULL DEFAULT false,
    "signed_by_team_id" TEXT,
    "listed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "signed_at" TIMESTAMP(3),

    CONSTRAINT "free_agents_pkey" PRIMARY KEY ("id")
);

-- CreateTable: waiver_claims
CREATE TABLE "waiver_claims" (
    "id" TEXT NOT NULL,
    "league_id" TEXT NOT NULL,
    "league_team_id" TEXT NOT NULL,
    "free_agent_id" TEXT NOT NULL,
    "drop_player_instance_id" TEXT NOT NULL,
    "bid_millions" DOUBLE PRECISION NOT NULL,
    "status" "WaiverClaimStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMP(3),

    CONSTRAINT "waiver_claims_pkey" PRIMARY KEY ("id")
);

-- CreateTable: league_chat_messages
CREATE TABLE "league_chat_messages" (
    "id" TEXT NOT NULL,
    "league_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "league_team_id" TEXT,
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "league_chat_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "season_awards_league_id_season_id_award_type_key" ON "season_awards"("league_id", "season_id", "award_type");
CREATE INDEX "season_awards_league_id_season_id_idx" ON "season_awards"("league_id", "season_id");
CREATE INDEX "free_agents_league_id_is_signed_position_idx" ON "free_agents"("league_id", "is_signed", "position");
CREATE INDEX "waiver_claims_league_id_status_idx" ON "waiver_claims"("league_id", "status");
CREATE INDEX "waiver_claims_free_agent_id_status_idx" ON "waiver_claims"("free_agent_id", "status");
CREATE INDEX "league_chat_messages_league_id_created_at_idx" ON "league_chat_messages"("league_id", "created_at");

-- AddForeignKey: lineups backup slots
ALTER TABLE "lineups" ADD CONSTRAINT "lineups_backup_pg_player_id_league_id_fkey" FOREIGN KEY ("backup_pg_player_id", "league_id") REFERENCES "player_instances"("id", "league_id") ON DELETE NO ACTION ON UPDATE CASCADE;
ALTER TABLE "lineups" ADD CONSTRAINT "lineups_backup_sg_player_id_league_id_fkey" FOREIGN KEY ("backup_sg_player_id", "league_id") REFERENCES "player_instances"("id", "league_id") ON DELETE NO ACTION ON UPDATE CASCADE;
ALTER TABLE "lineups" ADD CONSTRAINT "lineups_backup_sf_player_id_league_id_fkey" FOREIGN KEY ("backup_sf_player_id", "league_id") REFERENCES "player_instances"("id", "league_id") ON DELETE NO ACTION ON UPDATE CASCADE;
ALTER TABLE "lineups" ADD CONSTRAINT "lineups_backup_pf_player_id_league_id_fkey" FOREIGN KEY ("backup_pf_player_id", "league_id") REFERENCES "player_instances"("id", "league_id") ON DELETE NO ACTION ON UPDATE CASCADE;
ALTER TABLE "lineups" ADD CONSTRAINT "lineups_backup_c_player_id_league_id_fkey" FOREIGN KEY ("backup_c_player_id", "league_id") REFERENCES "player_instances"("id", "league_id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey: transfer_offers parent chain
ALTER TABLE "transfer_offers" ADD CONSTRAINT "transfer_offers_parent_offer_id_fkey" FOREIGN KEY ("parent_offer_id") REFERENCES "transfer_offers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey: season_awards
ALTER TABLE "season_awards" ADD CONSTRAINT "season_awards_league_id_fkey" FOREIGN KEY ("league_id") REFERENCES "leagues"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "season_awards" ADD CONSTRAINT "season_awards_season_id_league_id_fkey" FOREIGN KEY ("season_id", "league_id") REFERENCES "seasons"("id", "league_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "season_awards" ADD CONSTRAINT "season_awards_player_instance_id_league_id_fkey" FOREIGN KEY ("player_instance_id", "league_id") REFERENCES "player_instances"("id", "league_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "season_awards" ADD CONSTRAINT "season_awards_league_team_id_league_id_fkey" FOREIGN KEY ("league_team_id", "league_id") REFERENCES "league_teams"("id", "league_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey: free_agents
ALTER TABLE "free_agents" ADD CONSTRAINT "free_agents_league_id_fkey" FOREIGN KEY ("league_id") REFERENCES "leagues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey: waiver_claims
ALTER TABLE "waiver_claims" ADD CONSTRAINT "waiver_claims_league_id_fkey" FOREIGN KEY ("league_id") REFERENCES "leagues"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "waiver_claims" ADD CONSTRAINT "waiver_claims_league_team_id_league_id_fkey" FOREIGN KEY ("league_team_id", "league_id") REFERENCES "league_teams"("id", "league_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "waiver_claims" ADD CONSTRAINT "waiver_claims_free_agent_id_fkey" FOREIGN KEY ("free_agent_id") REFERENCES "free_agents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey: league_chat_messages
ALTER TABLE "league_chat_messages" ADD CONSTRAINT "league_chat_messages_league_id_fkey" FOREIGN KEY ("league_id") REFERENCES "leagues"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "league_chat_messages" ADD CONSTRAINT "league_chat_messages_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "league_chat_messages" ADD CONSTRAINT "league_chat_messages_league_team_id_league_id_fkey" FOREIGN KEY ("league_team_id", "league_id") REFERENCES "league_teams"("id", "league_id") ON DELETE NO ACTION ON UPDATE CASCADE;
