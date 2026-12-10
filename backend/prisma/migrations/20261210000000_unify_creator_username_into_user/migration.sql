/*
  Warnings:

  - You are about to drop the column `username` on the `CreatorProfile` table. All the data in the column will be lost.

*/
-- DropIndex
DROP INDEX `CreatorProfile_username_key` ON `CreatorProfile`;

-- DropIndex
DROP INDEX `CreatorProfile_username_idx` ON `CreatorProfile`;

-- AlterTable
ALTER TABLE `CreatorProfile` DROP COLUMN `username`;
