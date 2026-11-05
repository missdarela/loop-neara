-- CreateTable
CREATE TABLE `VideoPost` (
    `id` VARCHAR(191) NOT NULL,
    `storeId` VARCHAR(191) NOT NULL,
    `listingId` VARCHAR(191) NULL,
    `videoUrl` VARCHAR(191) NULL,
    `videoPublicId` VARCHAR(191) NULL,
    `thumbnailUrl` VARCHAR(191) NULL,
    `durationSeconds` INTEGER NULL,
    `caption` VARCHAR(2200) NULL,
    `status` ENUM('DRAFT', 'PUBLISHED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `VideoPost_storeId_idx`(`storeId`),
    INDEX `VideoPost_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `VideoPost_listingId_idx`(`listingId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `VideoPost` ADD CONSTRAINT `VideoPost_storeId_fkey` FOREIGN KEY (`storeId`) REFERENCES `Store`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `VideoPost` ADD CONSTRAINT `VideoPost_listingId_fkey` FOREIGN KEY (`listingId`) REFERENCES `Listing`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
