/*
  Warnings:

  - You are about to drop the `VideoPost` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE `VideoPost` DROP FOREIGN KEY `VideoPost_listingId_fkey`;

-- DropForeignKey
ALTER TABLE `VideoPost` DROP FOREIGN KEY `VideoPost_storeId_fkey`;

-- DropTable
DROP TABLE `VideoPost`;
