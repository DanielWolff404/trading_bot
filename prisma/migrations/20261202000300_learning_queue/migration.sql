ALTER TABLE `LearningCollection`
  ADD COLUMN `queuePaused` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `queueBlockedUntil` DATETIME(3) NULL,
  ADD COLUMN `queueBlockedReason` VARCHAR(191) NULL;

ALTER TABLE `LearningSource`
  ADD COLUMN `analysisStartedAt` DATETIME(3) NULL,
  ADD COLUMN `analysisCompletedAt` DATETIME(3) NULL,
  ADD INDEX `LearningSource_collectionId_status_updatedAt_idx` (`collectionId`, `status`, `updatedAt`);

UPDATE `LearningSource`
SET `status` = 'queued'
WHERE `status` = 'processing' OR (`status` = 'ready' AND `cursor` > 0);
