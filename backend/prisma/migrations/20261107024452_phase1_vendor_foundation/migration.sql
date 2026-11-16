-- AlterTable
ALTER TABLE `Store` ADD COLUMN `contactEmailVerified` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `contactPhoneVerified` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `coverPublicId` VARCHAR(191) NULL,
    ADD COLUMN `coverUrl` VARCHAR(191) NULL,
    ADD COLUMN `deliveryAvailable` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `locationVisibility` ENUM('EXACT', 'GENERAL', 'HIDDEN') NOT NULL DEFAULT 'GENERAL',
    ADD COLUMN `pickupAvailable` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `status` ENUM('ACTIVE', 'INACTIVE', 'SUSPENDED') NOT NULL DEFAULT 'ACTIVE';

-- CreateTable
CREATE TABLE `StoreBusinessType` (
    `id` VARCHAR(191) NOT NULL,
    `storeId` VARCHAR(191) NOT NULL,
    `type` ENUM('PHYSICAL', 'ONLINE', 'HOME_BASED') NOT NULL,

    INDEX `StoreBusinessType_storeId_idx`(`storeId`),
    UNIQUE INDEX `StoreBusinessType_storeId_type_key`(`storeId`, `type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `StoreSecondaryCategory` (
    `id` VARCHAR(191) NOT NULL,
    `storeId` VARCHAR(191) NOT NULL,
    `categoryId` VARCHAR(191) NOT NULL,

    INDEX `StoreSecondaryCategory_storeId_idx`(`storeId`),
    INDEX `StoreSecondaryCategory_categoryId_idx`(`categoryId`),
    UNIQUE INDEX `StoreSecondaryCategory_storeId_categoryId_key`(`storeId`, `categoryId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `StoreSlugHistory` (
    `id` VARCHAR(191) NOT NULL,
    `storeId` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `StoreSlugHistory_slug_key`(`slug`),
    INDEX `StoreSlugHistory_storeId_idx`(`storeId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ServiceCoverage` (
    `id` VARCHAR(191) NOT NULL,
    `storeId` VARCHAR(191) NOT NULL,
    `radiusKm` DECIMAL(8, 2) NULL,
    `namedAreas` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ServiceCoverage_storeId_key`(`storeId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `OnboardingDraft` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `status` ENUM('IN_PROGRESS', 'COMPLETED', 'ABANDONED') NOT NULL DEFAULT 'IN_PROGRESS',
    `currentStep` INTEGER NOT NULL DEFAULT 1,
    `storeName` VARCHAR(100) NULL,
    `slug` VARCHAR(70) NULL,
    `description` TEXT NULL,
    `businessTypes` JSON NULL,
    `primaryCategoryId` VARCHAR(191) NULL,
    `secondaryCategoryIds` JSON NULL,
    `logoUrl` VARCHAR(191) NULL,
    `logoPublicId` VARCHAR(191) NULL,
    `coverUrl` VARCHAR(191) NULL,
    `coverPublicId` VARCHAR(191) NULL,
    `locationData` JSON NULL,
    `locationVisibility` ENUM('EXACT', 'GENERAL', 'HIDDEN') NOT NULL DEFAULT 'GENERAL',
    `contactEmail` VARCHAR(191) NULL,
    `contactPhone` VARCHAR(191) NULL,
    `contactEmailVerified` BOOLEAN NOT NULL DEFAULT false,
    `contactPhoneVerified` BOOLEAN NOT NULL DEFAULT false,
    `deliveryAvailable` BOOLEAN NOT NULL DEFAULT false,
    `pickupAvailable` BOOLEAN NOT NULL DEFAULT false,
    `coverageRadiusKm` DECIMAL(8, 2) NULL,
    `coverageNamedAreas` JSON NULL,
    `termsAcceptedAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `OnboardingDraft_userId_key`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ContactVerificationToken` (
    `id` VARCHAR(191) NOT NULL,
    `storeId` VARCHAR(191) NOT NULL,
    `type` ENUM('EMAIL', 'PHONE') NOT NULL,
    `token` VARCHAR(191) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `verifiedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ContactVerificationToken_token_key`(`token`),
    INDEX `ContactVerificationToken_storeId_idx`(`storeId`),
    INDEX `ContactVerificationToken_token_idx`(`token`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `Store_status_idx` ON `Store`(`status`);

-- AddForeignKey
ALTER TABLE `StoreBusinessType` ADD CONSTRAINT `StoreBusinessType_storeId_fkey` FOREIGN KEY (`storeId`) REFERENCES `Store`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `StoreSecondaryCategory` ADD CONSTRAINT `StoreSecondaryCategory_storeId_fkey` FOREIGN KEY (`storeId`) REFERENCES `Store`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `StoreSecondaryCategory` ADD CONSTRAINT `StoreSecondaryCategory_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `Category`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `StoreSlugHistory` ADD CONSTRAINT `StoreSlugHistory_storeId_fkey` FOREIGN KEY (`storeId`) REFERENCES `Store`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ServiceCoverage` ADD CONSTRAINT `ServiceCoverage_storeId_fkey` FOREIGN KEY (`storeId`) REFERENCES `Store`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OnboardingDraft` ADD CONSTRAINT `OnboardingDraft_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ContactVerificationToken` ADD CONSTRAINT `ContactVerificationToken_storeId_fkey` FOREIGN KEY (`storeId`) REFERENCES `Store`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
