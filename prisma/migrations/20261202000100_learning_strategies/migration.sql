-- CreateTable
CREATE TABLE `LearningStrategy` (
    `id` VARCHAR(191) NOT NULL,
    `collectionId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `ruleVersions` JSON NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `LearningStrategy_collectionId_createdAt_idx`(`collectionId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `LearningStrategy` ADD CONSTRAINT `LearningStrategy_collectionId_fkey` FOREIGN KEY (`collectionId`) REFERENCES `LearningCollection`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

