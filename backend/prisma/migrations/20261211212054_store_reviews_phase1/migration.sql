-- AlterTable
ALTER TABLE `Notification` ADD COLUMN `reviewTransactionId` VARCHAR(191) NULL,
    ADD COLUMN `storeReviewId` VARCHAR(191) NULL,
    MODIFY `type` ENUM('REACTION', 'COMMENT', 'COMMENT_REPLY', 'COMMENT_LIKE', 'CREATOR_FOLLOW', 'REVIEW_REQUEST', 'REVIEW_RECEIVED') NOT NULL;

-- CreateTable
CREATE TABLE `ReviewTransaction` (
    `id` VARCHAR(191) NOT NULL,
    `storeId` VARCHAR(191) NOT NULL,
    `customerId` VARCHAR(191) NOT NULL,
    `recordedByVendorId` VARCHAR(191) NOT NULL,
    `source` ENUM('FYND_ORDER', 'EXTERNAL') NOT NULL DEFAULT 'EXTERNAL',
    `status` ENUM('PENDING_CONFIRMATION', 'CONFIRMED', 'DECLINED') NOT NULL DEFAULT 'PENDING_CONFIRMATION',
    `note` VARCHAR(300) NULL,
    `completedAt` DATETIME(3) NOT NULL,
    `confirmedAt` DATETIME(3) NULL,
    `declinedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ReviewTransaction_storeId_status_idx`(`storeId`, `status`),
    INDEX `ReviewTransaction_customerId_status_idx`(`customerId`, `status`),
    INDEX `ReviewTransaction_recordedByVendorId_idx`(`recordedByVendorId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `StoreReview` (
    `id` VARCHAR(191) NOT NULL,
    `storeId` VARCHAR(191) NOT NULL,
    `customerId` VARCHAR(191) NOT NULL,
    `transactionId` VARCHAR(191) NOT NULL,
    `rating` INTEGER NOT NULL,
    `title` VARCHAR(120) NULL,
    `body` TEXT NULL,
    `status` ENUM('PUBLISHED', 'HIDDEN', 'REMOVED') NOT NULL DEFAULT 'PUBLISHED',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `StoreReview_transactionId_key`(`transactionId`),
    INDEX `StoreReview_storeId_status_createdAt_idx`(`storeId`, `status`, `createdAt`),
    INDEX `StoreReview_customerId_idx`(`customerId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `StoreReviewRevision` (
    `id` VARCHAR(191) NOT NULL,
    `reviewId` VARCHAR(191) NOT NULL,
    `rating` INTEGER NOT NULL,
    `title` VARCHAR(120) NULL,
    `body` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `StoreReviewRevision_reviewId_idx`(`reviewId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ReviewReply` (
    `id` VARCHAR(191) NOT NULL,
    `reviewId` VARCHAR(191) NOT NULL,
    `vendorId` VARCHAR(191) NOT NULL,
    `body` VARCHAR(2000) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ReviewReply_reviewId_key`(`reviewId`),
    INDEX `ReviewReply_vendorId_idx`(`vendorId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ReviewReport` (
    `id` VARCHAR(191) NOT NULL,
    `reviewId` VARCHAR(191) NULL,
    `replyId` VARCHAR(191) NULL,
    `reporterId` VARCHAR(191) NOT NULL,
    `reason` ENUM('FAKE_SPAM', 'HARASSMENT', 'PERSONAL_INFO', 'IRRELEVANT', 'CONFLICT_OF_INTEREST', 'OTHER') NOT NULL,
    `details` VARCHAR(500) NULL,
    `status` ENUM('OPEN', 'RESOLVED', 'DISMISSED') NOT NULL DEFAULT 'OPEN',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ReviewReport_reviewId_idx`(`reviewId`),
    INDEX `ReviewReport_replyId_idx`(`replyId`),
    INDEX `ReviewReport_status_createdAt_idx`(`status`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Notification` ADD CONSTRAINT `Notification_reviewTransactionId_fkey` FOREIGN KEY (`reviewTransactionId`) REFERENCES `ReviewTransaction`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Notification` ADD CONSTRAINT `Notification_storeReviewId_fkey` FOREIGN KEY (`storeReviewId`) REFERENCES `StoreReview`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReviewTransaction` ADD CONSTRAINT `ReviewTransaction_storeId_fkey` FOREIGN KEY (`storeId`) REFERENCES `Store`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReviewTransaction` ADD CONSTRAINT `ReviewTransaction_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReviewTransaction` ADD CONSTRAINT `ReviewTransaction_recordedByVendorId_fkey` FOREIGN KEY (`recordedByVendorId`) REFERENCES `Vendor`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `StoreReview` ADD CONSTRAINT `StoreReview_storeId_fkey` FOREIGN KEY (`storeId`) REFERENCES `Store`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `StoreReview` ADD CONSTRAINT `StoreReview_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `StoreReview` ADD CONSTRAINT `StoreReview_transactionId_fkey` FOREIGN KEY (`transactionId`) REFERENCES `ReviewTransaction`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `StoreReviewRevision` ADD CONSTRAINT `StoreReviewRevision_reviewId_fkey` FOREIGN KEY (`reviewId`) REFERENCES `StoreReview`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReviewReply` ADD CONSTRAINT `ReviewReply_reviewId_fkey` FOREIGN KEY (`reviewId`) REFERENCES `StoreReview`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReviewReply` ADD CONSTRAINT `ReviewReply_vendorId_fkey` FOREIGN KEY (`vendorId`) REFERENCES `Vendor`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReviewReport` ADD CONSTRAINT `ReviewReport_reviewId_fkey` FOREIGN KEY (`reviewId`) REFERENCES `StoreReview`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReviewReport` ADD CONSTRAINT `ReviewReport_replyId_fkey` FOREIGN KEY (`replyId`) REFERENCES `ReviewReply`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReviewReport` ADD CONSTRAINT `ReviewReport_reporterId_fkey` FOREIGN KEY (`reporterId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
