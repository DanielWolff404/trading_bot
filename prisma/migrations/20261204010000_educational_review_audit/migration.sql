CREATE TABLE `EducationalReviewEvent` (
    `id` CHAR(64) NOT NULL,
    `subject` VARCHAR(100) NOT NULL,
    `detail` JSON NOT NULL,
    `reviewedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX `EducationalReviewEvent_subject_reviewedAt_idx`(`subject`, `reviewedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
