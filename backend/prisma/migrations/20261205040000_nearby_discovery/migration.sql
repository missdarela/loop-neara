-- Nearby discovery: shopper saved search area + structured creator-post
-- location (general area used for Nearby matching; coordinates stay
-- server-side and are never emitted publicly).

ALTER TABLE `User` ADD COLUMN `nearbyPreference` JSON NULL;

ALTER TABLE `CreatorPost` ADD COLUMN `locationId` VARCHAR(191) NULL,
  ADD INDEX `CreatorPost_locationId_idx` (`locationId`),
  ADD CONSTRAINT `CreatorPost_locationId_fkey`
    FOREIGN KEY (`locationId`) REFERENCES `Location` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE;
