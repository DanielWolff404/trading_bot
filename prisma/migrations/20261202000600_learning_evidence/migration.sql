ALTER TABLE `LearningSource` ADD COLUMN `rawTranscript` LONGTEXT NULL;
ALTER TABLE `LearningFinding` ADD COLUMN `verification` JSON NULL;
ALTER TABLE `LearningSectionLog` ADD COLUMN `stagedExtraction` JSON NULL;
