-- AlterTable
ALTER TABLE `Listing` ADD COLUMN `attributes` JSON NULL,
    ADD COLUMN `availability` ENUM('AVAILABLE', 'ON_ORDER', 'LIMITED_AVAILABILITY', 'OUT_OF_STOCK') NOT NULL DEFAULT 'AVAILABLE',
    ADD COLUMN `garmentCondition` ENUM('LIKE_NEW', 'GOOD', 'FAIR') NULL,
    ADD COLUMN `offerType` ENUM('READY_TO_WEAR', 'MADE_TO_FIT', 'FABRIC', 'CUSTOM_DESIGN') NULL,
    ADD COLUMN `pricingType` ENUM('FIXED_PRICE', 'STARTING_PRICE') NULL,
    MODIFY `condition` ENUM('NEW', 'PRE_OWNED', 'USED', 'LIKE_NEW', 'FAIRLY_USED', 'REFURBISHED') NULL;

-- Backfill fashion listing fields on existing rows.
-- Legacy used-condition values map to PRE_OWNED; LIKE_NEW keeps its
-- grade as a garmentCondition before the condition value is rewritten.
UPDATE `Listing` SET `garmentCondition` = 'LIKE_NEW' WHERE `condition` = 'LIKE_NEW';
UPDATE `Listing`
SET `condition` = 'PRE_OWNED'
WHERE `condition` IN ('USED', 'LIKE_NEW', 'FAIRLY_USED', 'REFURBISHED');
UPDATE `Listing` SET `garmentCondition` = NULL WHERE `condition` <> 'PRE_OWNED' OR `condition` IS NULL;

-- Existing product listings default to ready-to-wear with a fixed price;
-- services mirror their servicePricingType into the shared pricing mode.
UPDATE `Listing` SET `offerType` = 'READY_TO_WEAR' WHERE `type` = 'PRODUCT' AND `offerType` IS NULL;
UPDATE `Listing` SET `pricingType` = 'FIXED_PRICE' WHERE `type` = 'PRODUCT' AND `pricingType` IS NULL;
UPDATE `Listing`
SET `pricingType` = CASE WHEN `servicePricingType` = 'STARTING_FROM' THEN 'STARTING_PRICE' ELSE 'FIXED_PRICE' END
WHERE `type` = 'SERVICE' AND `pricingType` IS NULL;
