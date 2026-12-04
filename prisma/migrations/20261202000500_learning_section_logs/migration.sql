ALTER TABLE `LearningFinding` ADD COLUMN `checkpointKey` CHAR(64) NULL;
CREATE UNIQUE INDEX `LearningFinding_checkpointKey_key` ON `LearningFinding`(`checkpointKey`);

CREATE TABLE `LearningSectionLog` (
    `sourceId` VARCHAR(191) NOT NULL,
    `section` INTEGER NOT NULL,
    `status` VARCHAR(191) NOT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `failures` INTEGER NOT NULL DEFAULT 0,
    `errorType` VARCHAR(191) NULL,
    `message` VARCHAR(191) NULL,
    `retryAt` DATETIME(3) NULL,
    `updatedAt` DATETIME(3) NOT NULL,
    PRIMARY KEY (`sourceId`, `section`),
    CONSTRAINT `LearningSectionLog_sourceId_fkey` FOREIGN KEY (`sourceId`) REFERENCES `LearningSource`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
