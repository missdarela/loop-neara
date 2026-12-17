-- AlterTable
ALTER TABLE `User` ADD COLUMN `ageConfirmedAt` DATETIME(3) NULL,
    ADD COLUMN `ageDeclarationVersion` VARCHAR(191) NULL,
    ADD COLUMN `deletedAt` DATETIME(3) NULL;
