-- CreateTable
CREATE TABLE `LearningCollection` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `concepts` JSON NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LearningSource` (
    `id` VARCHAR(191) NOT NULL,
    `collectionId` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(191) NOT NULL,
    `url` VARCHAR(191) NULL,
    `parentUrl` VARCHAR(191) NULL,
    `sections` JSON NOT NULL,
    `cursor` INTEGER NOT NULL DEFAULT 0,
    `status` VARCHAR(191) NOT NULL,
    `error` VARCHAR(191) NULL,
    `updatedAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `LearningSource_collectionId_createdAt_idx`(`collectionId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LearningFinding` (
    `id` VARCHAR(191) NOT NULL,
    `sourceId` VARCHAR(191) NOT NULL,
    `category` VARCHAR(191) NOT NULL,
    `provenance` VARCHAR(191) NOT NULL,
    `statement` TEXT NOT NULL,
    `quotation` TEXT NOT NULL,
    `locator` VARCHAR(191) NOT NULL,
    `seconds` INTEGER NULL,
    `reviewedText` TEXT NULL,
    `approval` VARCHAR(191) NOT NULL DEFAULT 'draft',
    `condition` JSON NULL,
    `revision` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `LearningFinding_sourceId_approval_idx`(`sourceId`, `approval`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LearningBacktest` (
    `id` VARCHAR(191) NOT NULL,
    `collectionId` VARCHAR(191) NOT NULL,
    `symbol` VARCHAR(191) NOT NULL,
    `snapshot` JSON NOT NULL,
    `results` JSON NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `LearningBacktest_collectionId_createdAt_idx`(`collectionId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `LearningSource` ADD CONSTRAINT `LearningSource_collectionId_fkey` FOREIGN KEY (`collectionId`) REFERENCES `LearningCollection`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LearningFinding` ADD CONSTRAINT `LearningFinding_sourceId_fkey` FOREIGN KEY (`sourceId`) REFERENCES `LearningSource`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LearningBacktest` ADD CONSTRAINT `LearningBacktest_collectionId_fkey` FOREIGN KEY (`collectionId`) REFERENCES `LearningCollection`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

