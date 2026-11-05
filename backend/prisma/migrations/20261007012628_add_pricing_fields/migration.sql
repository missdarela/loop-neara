-- AlterTable
ALTER TABLE `Listing` ADD COLUMN `negotiable` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `servicePricingType` ENUM('FIXED', 'STARTING_FROM') NULL,
    MODIFY `condition` ENUM('NEW', 'USED', 'LIKE_NEW', 'FAIRLY_USED', 'REFURBISHED') NULL;
