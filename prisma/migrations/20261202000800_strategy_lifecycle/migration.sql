ALTER TABLE `LearningStrategy`
  ADD COLUMN `archivedAt` DATETIME(3) NULL,
  ADD COLUMN `previousVersionId` VARCHAR(191) NULL,
  ADD COLUMN `ruleSnapshot` JSON NULL;
