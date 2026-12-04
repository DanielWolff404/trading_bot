-- AlterTable
ALTER TABLE `LearningStrategy` ADD COLUMN `draftSourceId` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `YouTubePlaylist` (
    `id` VARCHAR(100) COLLATE utf8mb4_bin NOT NULL,
    `title` VARCHAR(255) NULL,
    `description` TEXT NULL,
    `videoIds` JSON NOT NULL,
    `sourceId` VARCHAR(191) NULL,

    UNIQUE INDEX `YouTubePlaylist_sourceId_key`(`sourceId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `YouTubeVideo` (
    `id` CHAR(11) COLLATE utf8mb4_bin NOT NULL,
    `sourceId` VARCHAR(191) NULL,
    `title` VARCHAR(255) NOT NULL,
    `description` TEXT NOT NULL,
    `thumbnails` JSON NOT NULL,
    `duration` VARCHAR(191) NULL,

    UNIQUE INDEX `YouTubeVideo_sourceId_key`(`sourceId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `VideoTranscript` (
    `videoId` CHAR(11) COLLATE utf8mb4_bin NOT NULL,
    `language` VARCHAR(191) NOT NULL,
    `automatic` BOOLEAN NOT NULL,
    `text` LONGTEXT NOT NULL,
    `sections` JSON NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`videoId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ImportJob` (
    `id` VARCHAR(120) COLLATE utf8mb4_bin NOT NULL,
    `kind` VARCHAR(191) NOT NULL,
    `target` VARCHAR(191) NOT NULL,
    `status` VARCHAR(191) NOT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `progress` INTEGER NOT NULL DEFAULT 0,
    `total` INTEGER NOT NULL DEFAULT 0,
    `error` VARCHAR(191) NULL,
    `availableAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lease` VARCHAR(191) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ImportJob_status_availableAt_idx`(`status`, `availableAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LearningAnalysis` (
    `sourceId` VARCHAR(191) NOT NULL,
    `start` INTEGER NOT NULL,
    `end` INTEGER NOT NULL,
    `findings` JSON NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`sourceId`, `start`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE UNIQUE INDEX `LearningStrategy_draftSourceId_key` ON `LearningStrategy`(`draftSourceId`);

-- AddForeignKey
ALTER TABLE `VideoTranscript` ADD CONSTRAINT `VideoTranscript_videoId_fkey` FOREIGN KEY (`videoId`) REFERENCES `YouTubeVideo`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

