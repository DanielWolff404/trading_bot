ALTER TABLE `LearningSource`
  ADD COLUMN `youtubeKey` CHAR(64) NULL,
  ADD COLUMN `youtubeId` VARCHAR(191) NULL,
  ADD COLUMN `metadata` JSON NULL,
  ADD COLUMN `playlistLessons` JSON NULL,
  ADD UNIQUE INDEX `LearningSource_youtubeKey_key` (`youtubeKey`);

ALTER TABLE `LearningFinding` ADD COLUMN `relations` JSON NULL;

CREATE TABLE `YouTubeQuota` (
  `day` VARCHAR(10) NOT NULL,
  `units` INTEGER NOT NULL DEFAULT 0,
  `connection` VARCHAR(191) NULL,
  PRIMARY KEY (`day`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
