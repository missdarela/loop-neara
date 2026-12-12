-- DropForeignKey
ALTER TABLE `Notification` DROP FOREIGN KEY `Notification_reviewTransactionId_fkey`;

-- DropForeignKey
ALTER TABLE `ReviewTransaction` DROP FOREIGN KEY `ReviewTransaction_customerId_fkey`;

-- DropForeignKey
ALTER TABLE `ReviewTransaction` DROP FOREIGN KEY `ReviewTransaction_recordedByVendorId_fkey`;

-- DropForeignKey
ALTER TABLE `ReviewTransaction` DROP FOREIGN KEY `ReviewTransaction_storeId_fkey`;

-- DropForeignKey
ALTER TABLE `StoreReview` DROP FOREIGN KEY `StoreReview_transactionId_fkey`;

-- DropIndex
DROP INDEX `Notification_reviewTransactionId_fkey` ON `Notification`;

-- DropIndex
DROP INDEX `StoreReview_transactionId_key` ON `StoreReview`;

-- AlterTable
ALTER TABLE `Notification` DROP COLUMN `reviewTransactionId`,
    MODIFY `type` ENUM('REACTION', 'COMMENT', 'COMMENT_REPLY', 'COMMENT_LIKE', 'CREATOR_FOLLOW', 'REVIEW_RECEIVED') NOT NULL;

-- AlterTable
ALTER TABLE `StoreReview` DROP COLUMN `transactionId`;

-- DropTable
DROP TABLE `ReviewTransaction`;

-- CreateIndex
CREATE UNIQUE INDEX `StoreReview_storeId_customerId_key` ON `StoreReview`(`storeId`, `customerId`);

-- DB-level rating bound — Prisma can't express CHECK; service + DTO
-- validate 1–5 as well, this is the last line against bad writes.
ALTER TABLE `StoreReview` ADD CONSTRAINT `StoreReview_rating_chk` CHECK (`rating` BETWEEN 1 AND 5);
