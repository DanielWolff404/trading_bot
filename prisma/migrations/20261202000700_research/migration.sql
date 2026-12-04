ALTER TABLE `LearningStrategy` ADD COLUMN `activatedAt` DATETIME(3) NULL;
CREATE TABLE `HistoricalCandle` (
  `conId` INTEGER NOT NULL,
  `timeframe` VARCHAR(3) NOT NULL,
  `startsAt` DATETIME(3) NOT NULL,
  `open` DOUBLE NOT NULL,
  `high` DOUBLE NOT NULL,
  `low` DOUBLE NOT NULL,
  `close` DOUBLE NOT NULL,
  `volume` DOUBLE NULL,
  PRIMARY KEY (`conId`, `timeframe`, `startsAt`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE `ResearchRisk` (
  `id` INTEGER NOT NULL,
  `settings` JSON NOT NULL,
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE `ResearchDecision` (
  `id` VARCHAR(191) NOT NULL,
  `strategyId` VARCHAR(191) NOT NULL,
  `symbol` VARCHAR(191) NOT NULL,
  `details` JSON NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `ResearchDecision_createdAt_idx` (`createdAt`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
