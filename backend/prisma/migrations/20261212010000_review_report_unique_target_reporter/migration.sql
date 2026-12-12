-- One report per reporter per target. NULL target columns don't
-- participate in uniqueness in MySQL, so each index only binds when
-- that target is set — review and reply reports stay independent.
-- Verified empty ReviewReport before applying; no data reconciliation
-- was required.
CREATE UNIQUE INDEX `ReviewReport_reviewId_reporterId_key` ON `ReviewReport`(`reviewId`, `reporterId`);

CREATE UNIQUE INDEX `ReviewReport_replyId_reporterId_key` ON `ReviewReport`(`replyId`, `reporterId`);
