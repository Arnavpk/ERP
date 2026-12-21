-- Org / RBAC foundation (Phase 3 of the multi-brand restructure).
--
-- Data-preserving: renames Boardroom → MeetingRoom, BoardroomBooking → MeetingRoomBooking and
-- ActivityLog → AuditLog in place, copies the old global categories into every office, and
-- backfills system roles + admin assignments from the old roles. Nothing is dropped.
--
-- Not done here (needs a person's input): mapping offices to a Brand / Location and creating the
-- migration custom roles. Run `npm run db:backfill-legacy -- --brand "<Brand name>"` afterwards.
--
-- Requires the btree_gist extension (available on RDS, Supabase, Neon, Azure, Cloud SQL, Aiven).

-- ═══ 1. Enums ═══
-- CreateEnum
CREATE TYPE "SystemRole" AS ENUM ('SUPER_ADMIN', 'ADMIN', 'USER');

-- CreateEnum
CREATE TYPE "InventoryRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'PARTIALLY_ISSUED', 'ISSUED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ImportDirection" AS ENUM ('IMPORT', 'EXPORT');

-- CreateEnum
CREATE TYPE "ImportStatus" AS ENUM ('COMPLETED', 'PARTIAL', 'FAILED');

-- CreateEnum
CREATE TYPE "BookingApprovalAction" AS ENUM ('APPROVED', 'REJECTED', 'CANCELLED', 'UPDATED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "WhatsAppAuthType" AS ENUM ('BEARER', 'API_KEY_HEADER', 'BASIC', 'QUERY_PARAM');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('EMAIL', 'WHATSAPP');

-- CreateEnum
CREATE TYPE "NotificationLogStatus" AS ENUM ('SENT', 'FAILED');

-- AlterEnum
ALTER TYPE "AssetEventType" ADD VALUE 'TRANSFERRED';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "InventoryTransactionType" ADD VALUE 'ISSUE';
ALTER TYPE "InventoryTransactionType" ADD VALUE 'RETURN';
ALTER TYPE "InventoryTransactionType" ADD VALUE 'ADJUSTMENT';

-- ═══ 2. Old global unique indexes (categories become per office; office names unique per location) ═══
-- DropIndex
DROP INDEX "AssetCategory_name_key";

-- DropIndex
DROP INDEX "InventoryCategory_code_key";

-- DropIndex
DROP INDEX "InventoryCategory_name_key";

-- DropIndex
DROP INDEX "Office_name_key";

-- ═══ 3. New columns on existing tables ═══
-- AlterTable
ALTER TABLE "AssetAssignment" ADD COLUMN     "transferredFromId" INTEGER;

-- AlterTable
ALTER TABLE "InventoryItem" ADD COLUMN     "itemCode" VARCHAR(50);

-- AlterTable
ALTER TABLE "InventoryTransaction" ADD COLUMN     "importLogId" INTEGER,
ADD COLUMN     "requestItemId" INTEGER;

-- AlterTable
ALTER TABLE "Office" ADD COLUMN     "locationId" INTEGER;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "systemRole" "SystemRole" NOT NULL DEFAULT 'USER',
ALTER COLUMN "officeId" DROP NOT NULL;

-- Categories: officeId is filled in step 6 and made NOT NULL there.
ALTER TABLE "InventoryCategory" ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "officeId" INTEGER,
ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "InventoryCategory" ALTER COLUMN "updatedAt" DROP DEFAULT;

ALTER TABLE "AssetCategory" ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "officeId" INTEGER,
ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "AssetCategory" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- ═══ 4. New tables ═══
-- CreateTable
CREATE TABLE "Brand" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "description" VARCHAR(255),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Brand_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Location" (
    "id" SERIAL NOT NULL,
    "brandId" INTEGER NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "city" VARCHAR(100),
    "state" VARCHAR(100),
    "country" VARCHAR(100),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Location_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminAssignment" (
    "id" SERIAL NOT NULL,
    "officeId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "assignedById" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "endedById" INTEGER,
    "note" VARCHAR(255),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdminAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserProfile" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "employeeCode" VARCHAR(50),
    "designation" VARCHAR(100),
    "department" VARCHAR(100),
    "phone" VARCHAR(20),
    "alternatePhone" VARCHAR(20),
    "emergencyContactName" VARCHAR(100),
    "emergencyContactPhone" VARCHAR(20),
    "address" VARCHAR(255),
    "dateOfJoining" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Permission" (
    "id" SERIAL NOT NULL,
    "key" VARCHAR(100) NOT NULL,
    "module" VARCHAR(50) NOT NULL,
    "action" VARCHAR(50) NOT NULL,
    "label" VARCHAR(100) NOT NULL,
    "description" VARCHAR(255),
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Permission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomRole" (
    "id" SERIAL NOT NULL,
    "officeId" INTEGER NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" VARCHAR(255),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomRole_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RolePermission" (
    "roleId" INTEGER NOT NULL,
    "permissionId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("roleId","permissionId")
);

-- CreateTable
CREATE TABLE "UserCustomRole" (
    "userId" INTEGER NOT NULL,
    "roleId" INTEGER NOT NULL,
    "assignedById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserCustomRole_pkey" PRIMARY KEY ("userId","roleId")
);

-- CreateTable
CREATE TABLE "RoleInventoryCategory" (
    "roleId" INTEGER NOT NULL,
    "categoryId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RoleInventoryCategory_pkey" PRIMARY KEY ("roleId","categoryId")
);

-- CreateTable
CREATE TABLE "RoleAssetCategory" (
    "roleId" INTEGER NOT NULL,
    "categoryId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RoleAssetCategory_pkey" PRIMARY KEY ("roleId","categoryId")
);

-- CreateTable
CREATE TABLE "InventoryRequest" (
    "id" SERIAL NOT NULL,
    "officeId" INTEGER NOT NULL,
    "requesterId" INTEGER NOT NULL,
    "status" "InventoryRequestStatus" NOT NULL DEFAULT 'PENDING',
    "purpose" VARCHAR(255),
    "reviewedById" INTEGER,
    "reviewedAt" TIMESTAMP(3),
    "rejectionReason" VARCHAR(255),
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InventoryRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryRequestItem" (
    "id" SERIAL NOT NULL,
    "requestId" INTEGER NOT NULL,
    "itemId" INTEGER NOT NULL,
    "quantityRequested" DECIMAL(12,2) NOT NULL,
    "quantityApproved" DECIMAL(12,2),
    "quantityIssued" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "quantityReturned" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "note" VARCHAR(255),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InventoryRequestItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryImportLog" (
    "id" SERIAL NOT NULL,
    "officeId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "direction" "ImportDirection" NOT NULL,
    "fileName" VARCHAR(255) NOT NULL,
    "status" "ImportStatus" NOT NULL,
    "totalRows" INTEGER NOT NULL DEFAULT 0,
    "createdCount" INTEGER NOT NULL DEFAULT 0,
    "updatedCount" INTEGER NOT NULL DEFAULT 0,
    "skippedCount" INTEGER NOT NULL DEFAULT 0,
    "failedCount" INTEGER NOT NULL DEFAULT 0,
    "errors" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InventoryImportLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Amenity" (
    "id" SERIAL NOT NULL,
    "officeId" INTEGER NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Amenity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MeetingRoomAmenity" (
    "roomId" INTEGER NOT NULL,
    "amenityId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MeetingRoomAmenity_pkey" PRIMARY KEY ("roomId","amenityId")
);

-- CreateTable
CREATE TABLE "BookingAmenity" (
    "bookingId" INTEGER NOT NULL,
    "amenityId" INTEGER NOT NULL,

    CONSTRAINT "BookingAmenity_pkey" PRIMARY KEY ("bookingId","amenityId")
);

-- CreateTable
CREATE TABLE "MeetingBookingApproval" (
    "id" SERIAL NOT NULL,
    "bookingId" INTEGER NOT NULL,
    "actorId" INTEGER NOT NULL,
    "action" "BookingApprovalAction" NOT NULL,
    "note" VARCHAR(255),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MeetingBookingApproval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SmtpConfiguration" (
    "id" SERIAL NOT NULL,
    "brandId" INTEGER NOT NULL,
    "locationId" INTEGER,
    "provider" VARCHAR(50),
    "host" VARCHAR(255) NOT NULL,
    "port" INTEGER NOT NULL,
    "username" VARCHAR(255) NOT NULL,
    "passwordEnc" TEXT NOT NULL,
    "secure" BOOLEAN NOT NULL DEFAULT false,
    "fromEmail" VARCHAR(191) NOT NULL,
    "fromName" VARCHAR(100),
    "replyToEmail" VARCHAR(191),
    "replyToName" VARCHAR(100),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastTestedAt" TIMESTAMP(3),
    "lastTestOk" BOOLEAN,
    "lastTestMessage" VARCHAR(500),
    "updatedById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SmtpConfiguration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhatsAppConfiguration" (
    "id" SERIAL NOT NULL,
    "brandId" INTEGER NOT NULL,
    "locationId" INTEGER,
    "provider" VARCHAR(50) NOT NULL,
    "senderId" VARCHAR(50),
    "apiUrl" VARCHAR(500) NOT NULL,
    "authType" "WhatsAppAuthType" NOT NULL DEFAULT 'BEARER',
    "authHeaderName" VARCHAR(100),
    "authKeyEnc" TEXT NOT NULL,
    "phoneNumberId" VARCHAR(50),
    "businessAccountId" VARCHAR(50),
    "webhookVerifyTokenEnc" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastTestedAt" TIMESTAMP(3),
    "lastTestOk" BOOLEAN,
    "lastTestMessage" VARCHAR(500),
    "updatedById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsAppConfiguration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationLog" (
    "id" SERIAL NOT NULL,
    "channel" "NotificationChannel" NOT NULL,
    "status" "NotificationLogStatus" NOT NULL,
    "officeId" INTEGER,
    "recipientUserId" INTEGER,
    "recipient" VARCHAR(191) NOT NULL,
    "subject" VARCHAR(255),
    "templateKey" VARCHAR(100),
    "error" VARCHAR(1000),
    "providerMessageId" VARCHAR(255),
    "smtpConfigId" INTEGER,
    "whatsappConfigId" INTEGER,
    "triggeredById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NotificationLog_pkey" PRIMARY KEY ("id")
);

-- ═══ 5. Renames (data kept) ═══
ALTER TABLE "Boardroom" RENAME TO "MeetingRoom";
ALTER SEQUENCE "Boardroom_id_seq" RENAME TO "MeetingRoom_id_seq";
ALTER TABLE "MeetingRoom" RENAME CONSTRAINT "Boardroom_pkey" TO "MeetingRoom_pkey";
ALTER TABLE "MeetingRoom" RENAME CONSTRAINT "Boardroom_officeId_fkey" TO "MeetingRoom_officeId_fkey";
DROP INDEX "Boardroom_officeId_key"; -- offices can now have many rooms

ALTER TABLE "BoardroomBooking" RENAME TO "MeetingRoomBooking";
ALTER SEQUENCE "BoardroomBooking_id_seq" RENAME TO "MeetingRoomBooking_id_seq";
ALTER TABLE "MeetingRoomBooking" RENAME COLUMN "boardroomId" TO "roomId";
ALTER TABLE "MeetingRoomBooking" RENAME CONSTRAINT "BoardroomBooking_pkey" TO "MeetingRoomBooking_pkey";
ALTER TABLE "MeetingRoomBooking" RENAME CONSTRAINT "BoardroomBooking_officeId_fkey" TO "MeetingRoomBooking_officeId_fkey";
ALTER TABLE "MeetingRoomBooking" RENAME CONSTRAINT "BoardroomBooking_boardroomId_fkey" TO "MeetingRoomBooking_roomId_fkey";
ALTER TABLE "MeetingRoomBooking" RENAME CONSTRAINT "BoardroomBooking_userId_fkey" TO "MeetingRoomBooking_userId_fkey";
ALTER TABLE "MeetingRoomBooking" RENAME CONSTRAINT "BoardroomBooking_reviewedById_fkey" TO "MeetingRoomBooking_reviewedById_fkey";
ALTER INDEX "BoardroomBooking_boardroomId_date_status_idx" RENAME TO "MeetingRoomBooking_roomId_date_status_idx";
ALTER INDEX "BoardroomBooking_userId_createdAt_idx" RENAME TO "MeetingRoomBooking_userId_createdAt_idx";
ALTER INDEX "BoardroomBooking_officeId_status_date_idx" RENAME TO "MeetingRoomBooking_officeId_status_date_idx";

ALTER TABLE "ActivityLog" RENAME TO "AuditLog";
ALTER SEQUENCE "ActivityLog_id_seq" RENAME TO "AuditLog_id_seq";
ALTER TABLE "AuditLog" RENAME CONSTRAINT "ActivityLog_pkey" TO "AuditLog_pkey";
ALTER TABLE "AuditLog" RENAME CONSTRAINT "ActivityLog_officeId_fkey" TO "AuditLog_officeId_fkey";
ALTER TABLE "AuditLog" RENAME CONSTRAINT "ActivityLog_userId_fkey" TO "AuditLog_userId_fkey";
ALTER INDEX "ActivityLog_officeId_createdAt_idx" RENAME TO "AuditLog_officeId_createdAt_idx";
ALTER INDEX "ActivityLog_entityType_entityId_idx" RENAME TO "AuditLog_entityType_entityId_idx";
ALTER INDEX "ActivityLog_userId_createdAt_idx" RENAME TO "AuditLog_userId_createdAt_idx";
ALTER TABLE "AuditLog" ADD COLUMN "metadata" JSONB, ADD COLUMN "ipAddress" VARCHAR(64);

-- ═══ 6. Data backfill ═══

-- 6a. Inventory categories: copy each old global category into every office, re-point items.
ALTER TABLE "InventoryCategory" ADD COLUMN "_sourceId" INTEGER;
INSERT INTO "InventoryCategory" ("officeId", "name", "code", "description", "sortOrder", "createdAt", "updatedAt", "_sourceId")
SELECT o."id", c."name", c."code", c."description", c."sortOrder", c."createdAt", CURRENT_TIMESTAMP, c."id"
FROM "InventoryCategory" c CROSS JOIN "Office" o
WHERE c."officeId" IS NULL;
UPDATE "InventoryItem" i SET "categoryId" = n."id"
FROM "InventoryCategory" n
WHERE n."_sourceId" = i."categoryId" AND n."officeId" = i."officeId";
DELETE FROM "InventoryCategory" WHERE "officeId" IS NULL;
ALTER TABLE "InventoryCategory" DROP COLUMN "_sourceId";
ALTER TABLE "InventoryCategory" ALTER COLUMN "officeId" SET NOT NULL;

-- 6b. Asset categories: same.
ALTER TABLE "AssetCategory" ADD COLUMN "_sourceId" INTEGER;
INSERT INTO "AssetCategory" ("officeId", "name", "group", "assignable", "sortOrder", "createdAt", "updatedAt", "_sourceId")
SELECT o."id", c."name", c."group", c."assignable", c."sortOrder", c."createdAt", CURRENT_TIMESTAMP, c."id"
FROM "AssetCategory" c CROSS JOIN "Office" o
WHERE c."officeId" IS NULL;
UPDATE "Asset" a SET "categoryId" = n."id"
FROM "AssetCategory" n
WHERE n."_sourceId" = a."categoryId" AND n."officeId" = a."officeId";
DELETE FROM "AssetCategory" WHERE "officeId" IS NULL;
ALTER TABLE "AssetCategory" DROP COLUMN "_sourceId";
ALTER TABLE "AssetCategory" ALTER COLUMN "officeId" SET NOT NULL;

-- 6c. Item codes for Excel matching, e.g. "PANTRY-0012" (unique: the item id is part of it).
UPDATE "InventoryItem" i SET "itemCode" = c."code" || '-' || LPAD(i."id"::text, 4, '0')
FROM "InventoryCategory" c
WHERE c."id" = i."categoryId" AND i."itemCode" IS NULL;

-- 6d. System roles and admin assignments.
--     Old owner → SUPER_ADMIN. In each office the earliest-created active (non-owner) admin becomes
--     that office's Admin. Every other account → USER; extra admins get an "Admin (legacy)" custom
--     role from scripts/backfill-legacy.mjs so nobody loses access.
UPDATE "User" SET "systemRole" = 'SUPER_ADMIN' WHERE "isOwner" = true;
INSERT INTO "AdminAssignment" ("officeId", "userId", "isActive", "assignedAt", "note", "createdAt", "updatedAt")
SELECT DISTINCT ON (u."officeId") u."officeId", u."id", true, u."createdAt", 'Migrated from the previous version', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "User" u
WHERE u."role" = 'ADMIN' AND u."isOwner" = false AND u."isActive" = true AND u."officeId" IS NOT NULL
ORDER BY u."officeId", u."createdAt", u."id";
UPDATE "User" u SET "systemRole" = 'ADMIN'
FROM "AdminAssignment" a
WHERE a."userId" = u."id" AND a."isActive" = true;

-- 6e. Starter amenities for every existing office (editable; new offices get the same set).
INSERT INTO "Amenity" ("officeId", "name", "sortOrder", "updatedAt")
SELECT o."id", a.name, a.sort, CURRENT_TIMESTAMP
FROM "Office" o CROSS JOIN (VALUES ('Live screen', 1), ('Whiteboard', 2), ('Projector', 3), ('Video conferencing', 4)) AS a(name, sort);

-- 6f. Approval history from existing reviewed bookings.
INSERT INTO "MeetingBookingApproval" ("bookingId", "actorId", "action", "note", "createdAt")
SELECT b."id", b."reviewedById", b."status"::text::"BookingApprovalAction",
       COALESCE(b."rejectionReason", b."cancellationReason"), COALESCE(b."reviewedAt", b."updatedAt")
FROM "MeetingRoomBooking" b
WHERE b."reviewedById" IS NOT NULL AND b."status" IN ('APPROVED', 'REJECTED', 'CANCELLED');

-- 6g. Safety checks before the new constraints (clear message instead of a cryptic failure).
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "MeetingRoomBooking" a
    JOIN "MeetingRoomBooking" b ON a."roomId" = b."roomId" AND a."date" = b."date" AND a."id" < b."id"
    WHERE a."status" = 'APPROVED' AND b."status" = 'APPROVED'
      AND a."startMinute" < b."endMinute" AND b."startMinute" < a."endMinute"
  ) THEN
    RAISE EXCEPTION 'Migration stopped: some APPROVED meeting room bookings overlap. Cancel one of each overlapping pair, then run the migration again.';
  END IF;
  IF EXISTS (SELECT "assetId" FROM "AssetAssignment" WHERE "returnedAt" IS NULL GROUP BY "assetId" HAVING COUNT(*) > 1) THEN
    RAISE EXCEPTION 'Migration stopped: an asset has more than one open assignment. Record the return of the older one, then run the migration again.';
  END IF;
  IF EXISTS (SELECT 1 FROM "InventoryItem" WHERE "quantity" < 0) THEN
    RAISE EXCEPTION 'Migration stopped: an inventory item has negative stock. Correct it, then run the migration again.';
  END IF;
END $$;

-- ═══ 7. Indexes ═══
-- CreateIndex
CREATE UNIQUE INDEX "Brand_name_key" ON "Brand"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Brand_code_key" ON "Brand"("code");

-- CreateIndex
CREATE INDEX "Brand_isActive_idx" ON "Brand"("isActive");

-- CreateIndex
CREATE INDEX "Location_brandId_isActive_idx" ON "Location"("brandId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "Location_brandId_name_key" ON "Location"("brandId", "name");

-- CreateIndex
CREATE INDEX "AdminAssignment_officeId_isActive_idx" ON "AdminAssignment"("officeId", "isActive");

-- CreateIndex
CREATE INDEX "AdminAssignment_userId_isActive_idx" ON "AdminAssignment"("userId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "AdminAssignment_one_active_per_office" ON "AdminAssignment"("officeId") WHERE ("isActive" = true);

-- CreateIndex
CREATE UNIQUE INDEX "AdminAssignment_one_active_per_user" ON "AdminAssignment"("userId") WHERE ("isActive" = true);

-- CreateIndex
CREATE UNIQUE INDEX "UserProfile_userId_key" ON "UserProfile"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Permission_key_key" ON "Permission"("key");

-- CreateIndex
CREATE UNIQUE INDEX "Permission_module_action_key" ON "Permission"("module", "action");

-- CreateIndex
CREATE INDEX "CustomRole_officeId_isActive_idx" ON "CustomRole"("officeId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "CustomRole_officeId_name_key" ON "CustomRole"("officeId", "name");

-- CreateIndex
CREATE INDEX "RolePermission_permissionId_idx" ON "RolePermission"("permissionId");

-- CreateIndex
CREATE INDEX "UserCustomRole_roleId_idx" ON "UserCustomRole"("roleId");

-- CreateIndex
CREATE INDEX "InventoryRequest_officeId_status_createdAt_idx" ON "InventoryRequest"("officeId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "InventoryRequest_requesterId_createdAt_idx" ON "InventoryRequest"("requesterId", "createdAt");

-- CreateIndex
CREATE INDEX "InventoryRequestItem_itemId_idx" ON "InventoryRequestItem"("itemId");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryRequestItem_requestId_itemId_key" ON "InventoryRequestItem"("requestId", "itemId");

-- CreateIndex
CREATE INDEX "InventoryImportLog_officeId_createdAt_idx" ON "InventoryImportLog"("officeId", "createdAt");

-- CreateIndex
CREATE INDEX "MeetingRoom_officeId_isActive_capacity_idx" ON "MeetingRoom"("officeId", "isActive", "capacity");

-- CreateIndex
CREATE UNIQUE INDEX "MeetingRoom_officeId_name_key" ON "MeetingRoom"("officeId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Amenity_officeId_name_key" ON "Amenity"("officeId", "name");

-- CreateIndex
CREATE INDEX "MeetingRoomAmenity_amenityId_idx" ON "MeetingRoomAmenity"("amenityId");

-- CreateIndex
CREATE INDEX "MeetingBookingApproval_bookingId_createdAt_idx" ON "MeetingBookingApproval"("bookingId", "createdAt");

-- CreateIndex
CREATE INDEX "SmtpConfiguration_brandId_locationId_idx" ON "SmtpConfiguration"("brandId", "locationId");

-- CreateIndex
CREATE UNIQUE INDEX "SmtpConfiguration_one_active_brand_wide" ON "SmtpConfiguration"("brandId") WHERE ("isActive" = true AND "locationId" IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "SmtpConfiguration_one_active_per_location" ON "SmtpConfiguration"("brandId", "locationId") WHERE ("isActive" = true AND "locationId" IS NOT NULL);

-- CreateIndex
CREATE INDEX "WhatsAppConfiguration_brandId_locationId_idx" ON "WhatsAppConfiguration"("brandId", "locationId");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppConfiguration_one_active_brand_wide" ON "WhatsAppConfiguration"("brandId") WHERE ("isActive" = true AND "locationId" IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppConfiguration_one_active_per_location" ON "WhatsAppConfiguration"("brandId", "locationId") WHERE ("isActive" = true AND "locationId" IS NOT NULL);

-- CreateIndex
CREATE INDEX "NotificationLog_officeId_createdAt_idx" ON "NotificationLog"("officeId", "createdAt");

-- CreateIndex
CREATE INDEX "NotificationLog_channel_status_createdAt_idx" ON "NotificationLog"("channel", "status", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_action_createdAt_idx" ON "AuditLog"("action", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AssetAssignment_transferredFromId_key" ON "AssetAssignment"("transferredFromId");

-- CreateIndex
CREATE UNIQUE INDEX "AssetAssignment_one_open_per_asset" ON "AssetAssignment"("assetId") WHERE ("returnedAt" IS NULL);

-- CreateIndex
CREATE INDEX "AssetCategory_officeId_isActive_idx" ON "AssetCategory"("officeId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "AssetCategory_officeId_name_key" ON "AssetCategory"("officeId", "name");

-- CreateIndex
CREATE INDEX "InventoryCategory_officeId_isActive_idx" ON "InventoryCategory"("officeId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryCategory_officeId_name_key" ON "InventoryCategory"("officeId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryCategory_officeId_code_key" ON "InventoryCategory"("officeId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryItem_officeId_itemCode_key" ON "InventoryItem"("officeId", "itemCode");

-- CreateIndex
CREATE INDEX "InventoryTransaction_requestItemId_idx" ON "InventoryTransaction"("requestItemId");

-- CreateIndex
CREATE INDEX "Office_locationId_isActive_idx" ON "Office"("locationId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "Office_locationId_name_key" ON "Office"("locationId", "name");

-- CreateIndex
CREATE INDEX "User_officeId_systemRole_isActive_idx" ON "User"("officeId", "systemRole", "isActive");

-- ═══ 8. Foreign keys ═══
-- AddForeignKey
ALTER TABLE "Location" ADD CONSTRAINT "Location_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Office" ADD CONSTRAINT "Office_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminAssignment" ADD CONSTRAINT "AdminAssignment_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES "Office"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminAssignment" ADD CONSTRAINT "AdminAssignment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminAssignment" ADD CONSTRAINT "AdminAssignment_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminAssignment" ADD CONSTRAINT "AdminAssignment_endedById_fkey" FOREIGN KEY ("endedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserProfile" ADD CONSTRAINT "UserProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomRole" ADD CONSTRAINT "CustomRole_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES "Office"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomRole" ADD CONSTRAINT "CustomRole_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "CustomRole"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "Permission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserCustomRole" ADD CONSTRAINT "UserCustomRole_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserCustomRole" ADD CONSTRAINT "UserCustomRole_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "CustomRole"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserCustomRole" ADD CONSTRAINT "UserCustomRole_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoleInventoryCategory" ADD CONSTRAINT "RoleInventoryCategory_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "CustomRole"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoleInventoryCategory" ADD CONSTRAINT "RoleInventoryCategory_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "InventoryCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoleAssetCategory" ADD CONSTRAINT "RoleAssetCategory_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "CustomRole"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoleAssetCategory" ADD CONSTRAINT "RoleAssetCategory_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "AssetCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryCategory" ADD CONSTRAINT "InventoryCategory_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES "Office"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryTransaction" ADD CONSTRAINT "InventoryTransaction_requestItemId_fkey" FOREIGN KEY ("requestItemId") REFERENCES "InventoryRequestItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryTransaction" ADD CONSTRAINT "InventoryTransaction_importLogId_fkey" FOREIGN KEY ("importLogId") REFERENCES "InventoryImportLog"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryRequest" ADD CONSTRAINT "InventoryRequest_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES "Office"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryRequest" ADD CONSTRAINT "InventoryRequest_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryRequest" ADD CONSTRAINT "InventoryRequest_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryRequestItem" ADD CONSTRAINT "InventoryRequestItem_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "InventoryRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryRequestItem" ADD CONSTRAINT "InventoryRequestItem_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "InventoryItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryImportLog" ADD CONSTRAINT "InventoryImportLog_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES "Office"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryImportLog" ADD CONSTRAINT "InventoryImportLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetCategory" ADD CONSTRAINT "AssetCategory_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES "Office"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetAssignment" ADD CONSTRAINT "AssetAssignment_transferredFromId_fkey" FOREIGN KEY ("transferredFromId") REFERENCES "AssetAssignment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Amenity" ADD CONSTRAINT "Amenity_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES "Office"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MeetingRoomAmenity" ADD CONSTRAINT "MeetingRoomAmenity_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "MeetingRoom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MeetingRoomAmenity" ADD CONSTRAINT "MeetingRoomAmenity_amenityId_fkey" FOREIGN KEY ("amenityId") REFERENCES "Amenity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingAmenity" ADD CONSTRAINT "BookingAmenity_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "MeetingRoomBooking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingAmenity" ADD CONSTRAINT "BookingAmenity_amenityId_fkey" FOREIGN KEY ("amenityId") REFERENCES "Amenity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MeetingBookingApproval" ADD CONSTRAINT "MeetingBookingApproval_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "MeetingRoomBooking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MeetingBookingApproval" ADD CONSTRAINT "MeetingBookingApproval_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmtpConfiguration" ADD CONSTRAINT "SmtpConfiguration_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmtpConfiguration" ADD CONSTRAINT "SmtpConfiguration_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmtpConfiguration" ADD CONSTRAINT "SmtpConfiguration_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppConfiguration" ADD CONSTRAINT "WhatsAppConfiguration_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppConfiguration" ADD CONSTRAINT "WhatsAppConfiguration_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppConfiguration" ADD CONSTRAINT "WhatsAppConfiguration_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationLog" ADD CONSTRAINT "NotificationLog_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES "Office"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationLog" ADD CONSTRAINT "NotificationLog_recipientUserId_fkey" FOREIGN KEY ("recipientUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationLog" ADD CONSTRAINT "NotificationLog_triggeredById_fkey" FOREIGN KEY ("triggeredById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationLog" ADD CONSTRAINT "NotificationLog_smtpConfigId_fkey" FOREIGN KEY ("smtpConfigId") REFERENCES "SmtpConfiguration"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationLog" ADD CONSTRAINT "NotificationLog_whatsappConfigId_fkey" FOREIGN KEY ("whatsappConfigId") REFERENCES "WhatsAppConfiguration"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ═══ 9. Constraints Prisma cannot express (keep these when generating future migrations) ═══
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- No two APPROVED bookings (including admin blocks) may overlap in the same room on the same day.
ALTER TABLE "MeetingRoomBooking" ADD CONSTRAINT "MeetingRoomBooking_no_overlap"
  EXCLUDE USING gist ("roomId" WITH =, "date" WITH =, int4range("startMinute", "endMinute") WITH &&)
  WHERE ("status" = 'APPROVED');
ALTER TABLE "MeetingRoomBooking" ADD CONSTRAINT "MeetingRoomBooking_valid_time_range"
  CHECK ("startMinute" >= 0 AND "endMinute" <= 1440 AND "endMinute" > "startMinute");
ALTER TABLE "MeetingRoomBooking" ADD CONSTRAINT "MeetingRoomBooking_attendees_positive" CHECK ("attendees" > 0);
ALTER TABLE "MeetingRoom" ADD CONSTRAINT "MeetingRoom_capacity_positive" CHECK ("capacity" > 0);

-- Stock can never go below zero.
ALTER TABLE "InventoryItem" ADD CONSTRAINT "InventoryItem_quantity_not_negative" CHECK ("quantity" >= 0);
ALTER TABLE "InventoryTransaction" ADD CONSTRAINT "InventoryTransaction_quantity_positive" CHECK ("quantity" > 0);
ALTER TABLE "InventoryRequestItem" ADD CONSTRAINT "InventoryRequestItem_quantities_valid"
  CHECK ("quantityRequested" > 0 AND "quantityIssued" >= 0 AND "quantityReturned" >= 0 AND "quantityReturned" <= "quantityIssued");

-- A SUPER_ADMIN has no office requirement; everyone else must belong to one.
ALTER TABLE "User" ADD CONSTRAINT "User_office_required_unless_super_admin"
  CHECK ("systemRole" = 'SUPER_ADMIN' OR "officeId" IS NOT NULL);
