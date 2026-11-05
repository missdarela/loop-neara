-- AlterTable
ALTER TABLE `Category` ADD COLUMN `description` VARCHAR(500) NULL,
    ADD COLUMN `type` ENUM('PRODUCT', 'SERVICE') NOT NULL DEFAULT 'PRODUCT';

-- CreateIndex
CREATE INDEX `Category_type_idx` ON `Category`(`type`);
