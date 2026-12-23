-- Deleting a person removes their login and personal details but keeps the row (with their name),
-- because usage, asset, booking and approval history points at it.
ALTER TABLE "User" ADD COLUMN "deletedAt" TIMESTAMP(3);

-- A deleted account gives its email back, so the address can be used for a new account.
ALTER TABLE "User" ALTER COLUMN "email" DROP NOT NULL;

ALTER TABLE "User" ADD CONSTRAINT "User_email_unless_deleted" CHECK ("email" IS NOT NULL OR "deletedAt" IS NOT NULL);
ALTER TABLE "User" ADD CONSTRAINT "User_deleted_is_inactive" CHECK ("deletedAt" IS NULL OR "isActive" = false);
