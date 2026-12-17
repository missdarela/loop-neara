-- AlterTable
ALTER TABLE `Category` ADD COLUMN `allowsRent` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `deprecated` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `Listing` ADD COLUMN `listingMode` ENUM('SALE', 'RENT') NOT NULL DEFAULT 'SALE';

-- CreateTable
CREATE TABLE `ShopperInterest` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `categoryId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ShopperInterest_categoryId_idx`(`categoryId`),
    UNIQUE INDEX `ShopperInterest_userId_categoryId_key`(`userId`, `categoryId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `Category_deprecated_idx` ON `Category`(`deprecated`);

-- AddForeignKey
ALTER TABLE `ShopperInterest` ADD CONSTRAINT `ShopperInterest_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ShopperInterest` ADD CONSTRAINT `ShopperInterest_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `Category`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
