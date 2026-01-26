-- CreateTable
CREATE TABLE "Word" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "textUthmani" TEXT NOT NULL,
    "textImlaai" TEXT,
    "root" TEXT,
    "lemma" TEXT,
    "morphology" JSONB
);

-- CreateTable
CREATE TABLE "WordOccurrence" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "wordId" INTEGER NOT NULL,
    "surah" INTEGER NOT NULL,
    "ayah" INTEGER NOT NULL,
    "wordIndex" INTEGER NOT NULL,
    "globalIndex" INTEGER NOT NULL,
    "prevWordId" INTEGER,
    "nextWordId" INTEGER,
    "prevOccurrenceId" INTEGER,
    "nextOccurrenceId" INTEGER,
    CONSTRAINT "WordOccurrence_wordId_fkey" FOREIGN KEY ("wordId") REFERENCES "Word" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Word_lemma_idx" ON "Word"("lemma");

-- CreateIndex
CREATE INDEX "Word_root_idx" ON "Word"("root");

-- CreateIndex
CREATE INDEX "Word_textUthmani_idx" ON "Word"("textUthmani");

-- CreateIndex
CREATE UNIQUE INDEX "WordOccurrence_globalIndex_key" ON "WordOccurrence"("globalIndex");

-- CreateIndex
CREATE INDEX "WordOccurrence_surah_ayah_idx" ON "WordOccurrence"("surah", "ayah");

-- CreateIndex
CREATE INDEX "WordOccurrence_wordId_idx" ON "WordOccurrence"("wordId");

-- CreateIndex
CREATE UNIQUE INDEX "WordOccurrence_surah_ayah_wordIndex_key" ON "WordOccurrence"("surah", "ayah", "wordIndex");
