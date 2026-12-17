-- AlterTable
ALTER TABLE `User` ADD COLUMN `suspendedAt` DATETIME(3) NULL,
    ADD COLUMN `suspensionReason` VARCHAR(500) NULL;

-- CreateTable
CREATE TABLE `ContentReport` (
    `id` VARCHAR(191) NOT NULL,
    `reporterId` VARCHAR(191) NOT NULL,
    `targetType` ENUM('LISTING', 'STORE', 'CREATOR_POST', 'USER') NOT NULL,
    `targetId` VARCHAR(64) NOT NULL,
    `reason` ENUM('SPAM', 'HARASSMENT', 'INAPPROPRIATE', 'OTHER') NOT NULL,
    `details` VARCHAR(1000) NULL,
    `status` ENUM('OPEN', 'RESOLVED', 'DISMISSED') NOT NULL DEFAULT 'OPEN',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ContentReport_targetType_targetId_idx`(`targetType`, `targetId`),
    INDEX `ContentReport_status_createdAt_idx`(`status`, `createdAt`),
    UNIQUE INDEX `ContentReport_reporterId_targetType_targetId_key`(`reporterId`, `targetType`, `targetId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ModerationAction` (
    `id` VARCHAR(191) NOT NULL,
    `moderatorId` VARCHAR(191) NULL,
    `actionType` ENUM('REPORT_RESOLVED', 'REPORT_DISMISSED', 'REPORT_ESCALATED', 'CONTENT_ARCHIVED', 'REVIEW_HIDDEN', 'REVIEW_RESTORED', 'REVIEW_REMOVED', 'COMMENT_REMOVED', 'COMMENT_RESTORED', 'STORE_SUSPENDED', 'STORE_RESTORED', 'VENDOR_SUSPENDED', 'VENDOR_RESTORED', 'USER_SUSPENDED', 'USER_UNSUSPENDED') NOT NULL,
    `targetType` ENUM('LISTING', 'STORE', 'CREATOR_POST', 'USER', 'COMMENT', 'REVIEW', 'REVIEW_REPLY', 'CONVERSATION') NOT NULL,
    `targetId` VARCHAR(64) NOT NULL,
    `sourceReportType` VARCHAR(20) NULL,
    `sourceReportId` VARCHAR(64) NULL,
    `reason` VARCHAR(500) NULL,
    `notes` VARCHAR(2000) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ModerationAction_targetType_targetId_idx`(`targetType`, `targetId`),
    INDEX `ModerationAction_moderatorId_idx`(`moderatorId`),
    INDEX `ModerationAction_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ModerationAppeal` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `actionId` VARCHAR(191) NULL,
    `reason` VARCHAR(2000) NOT NULL,
    `status` ENUM('PENDING', 'GRANTED', 'DENIED') NOT NULL DEFAULT 'PENDING',
    `decisionNote` VARCHAR(1000) NULL,
    `decidedById` VARCHAR(191) NULL,
    `decidedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ModerationAppeal_userId_idx`(`userId`),
    INDEX `ModerationAppeal_status_idx`(`status`),
    INDEX `ModerationAppeal_actionId_idx`(`actionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ContentReport` ADD CONSTRAINT `ContentReport_reporterId_fkey` FOREIGN KEY (`reporterId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ModerationAction` ADD CONSTRAINT `ModerationAction_moderatorId_fkey` FOREIGN KEY (`moderatorId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ModerationAppeal` ADD CONSTRAINT `ModerationAppeal_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ModerationAppeal` ADD CONSTRAINT `ModerationAppeal_actionId_fkey` FOREIGN KEY (`actionId`) REFERENCES `ModerationAction`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ModerationAppeal` ADD CONSTRAINT `ModerationAppeal_decidedById_fkey` FOREIGN KEY (`decidedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
