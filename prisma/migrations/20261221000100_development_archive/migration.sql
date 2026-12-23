-- CreateTable
CREATE TABLE `DevBar` (
    `symbol` VARCHAR(8) NOT NULL,
    `frame` VARCHAR(3) NOT NULL,
    `stamp` DATETIME(3) NOT NULL,
    `session` CHAR(10) NOT NULL,
    `open` DOUBLE NOT NULL,
    `high` DOUBLE NOT NULL,
    `low` DOUBLE NOT NULL,
    `close` DOUBLE NOT NULL,
    `volume` DOUBLE NULL,
    `batch` VARCHAR(40) NOT NULL,

    INDEX `DevBar_batch_idx`(`batch`),
    INDEX `DevBar_symbol_session_frame_idx`(`symbol`, `session`, `frame`),
    PRIMARY KEY (`symbol`, `frame`, `stamp`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DevSession` (
    `symbol` VARCHAR(8) NOT NULL,
    `session` CHAR(10) NOT NULL,
    `opens` DATETIME(3) NOT NULL,
    `closes` DATETIME(3) NOT NULL,
    `zone` VARCHAR(32) NOT NULL,
    `batch` VARCHAR(40) NOT NULL,

    INDEX `DevSession_batch_idx`(`batch`),
    PRIMARY KEY (`symbol`, `session`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DevBatch` (
    `id` VARCHAR(40) NOT NULL,
    `symbol` VARCHAR(8) NOT NULL,
    `contract` INTEGER NOT NULL,
    `frame` VARCHAR(3) NOT NULL,
    `through` CHAR(10) NOT NULL,
    `state` VARCHAR(20) NOT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `firstDay` CHAR(10) NULL,
    `lastDay` CHAR(10) NULL,
    `rows` INTEGER NOT NULL DEFAULT 0,
    `digest` CHAR(64) NULL,
    `issue` VARCHAR(64) NULL,
    `retryAt` DATETIME(3) NULL,
    `updated` DATETIME(3) NOT NULL,

    UNIQUE INDEX `DevBatch_symbol_frame_through_key`(`symbol`, `frame`, `through`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DevFx` (
    `session` CHAR(10) NOT NULL,
    `dkkPerEuro` DOUBLE NOT NULL,
    `usdPerEuro` DOUBLE NOT NULL,
    `dkkPerUsd` DOUBLE NOT NULL,
    `source` VARCHAR(40) NOT NULL,
    `collected` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`session`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

