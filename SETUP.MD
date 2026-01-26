Overall goal
Implement a local Quran word database with:

SQLite + Prisma as the schema/ORM layer.

Two tables:

Word (unique word forms).

WordOccurrence (each token in the mushaf with navigation links).

A Node.js script that imports Quranic.csv and populates:

The Word lexicon (deduplicated by a stable key).

The WordOccurrence rows with:

surah, ayah, wordIndex, globalIndex

prevWordId / nextWordId

prevOccurrenceId / nextOccurrenceId

Step 1: Initialize the project
Create a new Node.js + TypeScript project:

bash
mkdir quran-db && cd quran-db
npm init -y
npm install typescript ts-node @types/node --save-dev
npx tsc --init
Set "module": "commonjs" and "target": "ES2020" (or similar) in tsconfig.json if needed.

Step 2: Install Prisma + SQLite
Install Prisma CLI and client:

bash
npm install prisma --save-dev
npm install @prisma/client
npx prisma init --datasource-provider sqlite
This creates prisma/schema.prisma and .env.

In .env, set the SQLite file:

text
DATABASE_URL="file:./quran.sqlite"
Step 3: Design the Prisma schema
Update prisma/schema.prisma to define Word and WordOccurrence models.

Instructions for Claude:

Open prisma/schema.prisma and replace the model User example with:

text
datasource db {
  provider = "sqlite"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}

model Word {
  id           Int               @id @default(autoincrement())
  textUthmani  String
  textImlaai   String?
  root         String?
  lemma        String?
  morphology   Json?

  occurrences  WordOccurrence[]
  
  @@index([lemma])
  @@index([root])
  @@index([textUthmani])
}

model WordOccurrence {
  id                 Int    @id @default(autoincrement())
  word               Word   @relation(fields: [wordId], references: [id])
  wordId             Int

  surah              Int
  ayah               Int
  wordIndex          Int    // position in the ayah (1-based)
  globalIndex        Int    @unique // position across entire Quran (1-based)

  prevWordId         Int?   // FK to WordOccurrence.id
  nextWordId         Int?
  prevOccurrenceId   Int?   // FK to WordOccurrence.id
  nextOccurrenceId   Int?

  @@unique([surah, ayah, wordIndex])
  @@index([surah, ayah])
  @@index([wordId])
}
Then:

bash
npx prisma migrate dev --name init_quran_schema
npx prisma generate
This will create quran.sqlite and the tables.

Step 4: Place Quranic.csv and inspect its columns
Put Quranic.csv in the project root (or ./data/Quranic.csv).

Claude should open the file (or show a preview) and identify exact column names.

Assume for now it has columns like:

surah

ayah

word_index

text_uthmani

text_imlaai

root

lemma

morphology (stringified JSON or plain text)

If the column names differ, Claude must adjust the mapping accordingly.

Step 5: Install CSV parser and helper libs
Install a CSV parser and any helpers:

bash
npm install csv-parse
npm install zod
(zod is optional but useful for light validation.)

Step 6: Implement the import script
Create scripts/import-quran.ts with the following responsibilities:

Read Quranic.csv row by row.

Build an in-memory lexicon map to avoid duplicate Word inserts.

Insert Word records.

Insert WordOccurrence records with surah, ayah, wordIndex, globalIndex.

After all rows inserted, run a second pass to fill prevWordId / nextWordId.

Third pass to fill prevOccurrenceId / nextOccurrenceId.

Concrete instructions for Claude to implement:

6.1 Basic scaffolding
In scripts/import-quran.ts:

ts
import fs from 'fs';
import path from 'path';
import { parse } from 'csv-parse';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

type CsvRow = {
  surah: string;
  ayah: string;
  word_index: string;
  text_uthmani: string;
  text_imlaai?: string;
  root?: string;
  lemma?: string;
  morphology?: string;
};

async function main() {
  const csvPath = path.join(__dirname, '..', 'Quranic.csv'); // adjust if needed

  // 1. Read CSV
  const rows: CsvRow[] = await readCsv(csvPath);

  // 2. Import data into DB
  await importRows(rows);

  // 3. Populate navigation fields
  await populatePrevNextWords();
  await populatePrevNextOccurrences();

  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
Implement readCsv, importRows, populatePrevNextWords, populatePrevNextOccurrences as below.

6.2 Implement readCsv
ts
function readCsv(csvPath: string): Promise<CsvRow[]> {
  return new Promise((resolve, reject) => {
    const rows: CsvRow[] = [];
    fs.createReadStream(csvPath)
      .pipe(parse({
        columns: true,
        trim: true,
      }))
      .on('data', (record: any) => {
        rows.push(record as CsvRow);
      })
      .on('end', () => resolve(rows))
      .on('error', (err) => reject(err));
  });
}
Adjust field names if Quranic.csv uses different headers.

6.3 Implement importRows
Rules:

Maintain a Map<string, number> where the key is a combination like textUthmani|lemma|root.

For each row:

Normalize surah, ayah, word_index to integers.

Parse morphology as JSON if it looks like JSON; otherwise store as a string.

Look up or create Word.

Insert WordOccurrence with:

wordId

surah, ayah, wordIndex

globalIndex = incremental counter starting at 1

Implement:

ts
async function importRows(rows: CsvRow[]) {
  console.log(`Importing ${rows.length} rows...`);

  const lexicon = new Map<string, number>();
  let globalIndex = 1;

  for (const row of rows) {
    const surah = parseInt(row.surah, 10);
    const ayah = parseInt(row.ayah, 10);
    const wordIndex = parseInt(row.word_index, 10);

    const textUthmani = row.text_uthmani;
    const textImlaai = row.text_imlaai || null;
    const root = row.root || null;
    const lemma = row.lemma || null;

    let morphology: any = null;
    if (row.morphology) {
      try {
        morphology = JSON.parse(row.morphology);
      } catch {
        morphology = row.morphology;
      }
    }

    const lexKey = `${textUthmani}|${lemma ?? ''}|${root ?? ''}|${JSON.stringify(morphology)}`;

    let wordId = lexicon.get(lexKey);
    if (!wordId) {
      const created = await prisma.word.create({
        data: {
          textUthmani,
          textImlaai,
          root,
          lemma,
          morphology,
        },
      });
      wordId = created.id;
      lexicon.set(lexKey, wordId);
    }

    await prisma.wordOccurrence.create({
      data: {
        wordId,
        surah,
        ayah,
        wordIndex,
        globalIndex,
      },
    });

    globalIndex += 1;
  }

  console.log('Import complete');
}
If performance is an issue, Claude can batch inserts with createMany and pre‑collect data, but start simple.

Step 7: Populate prevWordId / nextWordId
The logic: by globalIndex order, link each row to its neighbors.

Claude should implement populatePrevNextWords using two queries:

ts
async function populatePrevNextWords() {
  console.log('Populating prevWordId / nextWordId...');

  // Fetch all occurrences ordered by globalIndex
  const all = await prisma.wordOccurrence.findMany({
    orderBy: { globalIndex: 'asc' },
    select: { id: true, globalIndex: true },
  });

  // Build updates
  const updates: { id: number; prevWordId: number | null; nextWordId: number | null }[] = [];

  for (let i = 0; i < all.length; i++) {
    const current = all[i];
    const prev = i > 0 ? all[i - 1] : null;
    const next = i < all.length - 1 ? all[i + 1] : null;

    updates.push({
      id: current.id,
      prevWordId: prev ? prev.id : null,
      nextWordId: next ? next.id : null,
    });
  }

  // Apply updates in batches
  const BATCH_SIZE = 500;
  for (let i = 0; i < updates.length; i += BATCH_SIZE) {
    const batch = updates.slice(i, i + BATCH_SIZE);
    const tx = batch.map((u) =>
      prisma.wordOccurrence.update({
        where: { id: u.id },
        data: {
          prevWordId: u.prevWordId,
          nextWordId: u.nextWordId,
        },
      }),
    );
    await prisma.$transaction(tx);
  }

  console.log('prevWordId / nextWordId populated');
}
Step 8: Populate prevOccurrenceId / nextOccurrenceId
Logic:

For each wordId, sort its occurrences by globalIndex.

Link them as a per‑word linked list.

Implementation:

ts
async function populatePrevNextOccurrences() {
  console.log('Populating prevOccurrenceId / nextOccurrenceId...');

  // Fetch all occurrences grouped by wordId
  const all = await prisma.wordOccurrence.findMany({
    orderBy: [
      { wordId: 'asc' },
      { globalIndex: 'asc' },
    ],
    select: {
      id: true,
      wordId: true,
      globalIndex: true,
    },
  });

  const updates: { id: number; prevOccurrenceId: number | null; nextOccurrenceId: number | null }[] = [];

  let i = 0;
  while (i < all.length) {
    const currentWordId = all[i].wordId;
    const group: typeof all = [];

    // collect all with same wordId
    while (i < all.length && all[i].wordId === currentWordId) {
      group.push(all[i]);
      i++;
    }

    for (let j = 0; j < group.length; j++) {
      const curr = group[j];
      const prev = j > 0 ? group[j - 1] : null;
      const next = j < group.length - 1 ? group[j + 1] : null;

      updates.push({
        id: curr.id,
        prevOccurrenceId: prev ? prev.id : null,
        nextOccurrenceId: next ? next.id : null,
      });
    }
  }

  const BATCH_SIZE = 500;
  for (let k = 0; k < updates.length; k += BATCH_SIZE) {
    const batch = updates.slice(k, k + BATCH_SIZE);
    const tx = batch.map((u) =>
      prisma.wordOccurrence.update({
        where: { id: u.id },
        data: {
          prevOccurrenceId: u.prevOccurrenceId,
          nextOccurrenceId: u.nextOccurrenceId,
        },
      }),
    );
    await prisma.$transaction(tx);
  }

  console.log('prevOccurrenceId / nextOccurrenceId populated');
}
Step 9: Add npm script and run
In package.json, add:

json
"scripts": {
  "import:quran": "ts-node scripts/import-quran.ts",
  "prisma:migrate": "prisma migrate dev",
  "prisma:studio": "prisma studio"
}
Then run:

bash
npm run import:quran
After it completes:

bash
npx prisma studio
Use Prisma Studio to visually inspect:

Word rows (lexicon size).

WordOccurrence rows (should match total tokens).

Links:

Pick a WordOccurrence and inspect prevWordId / nextWordId.

Pick a WordOccurrence and traverse prevOccurrenceId chain for the same wordId.

Step 10: Quick sanity queries (optional)
Ask Claude to create a small scripts/test-queries.ts with examples like:

All words in a given ayah:

ts
const words = await prisma.wordOccurrence.findMany({
  where: { surah: 2, ayah: 255 },
  orderBy: { wordIndex: 'asc' },
  include: { word: true },
});
All occurrences of a root:

ts
const occurrences = await prisma.wordOccurrence.findMany({
  where: {
    word: {
      root: 'ك-ت-ب',
    },
  },
  orderBy: { globalIndex: 'asc' },
  include: { word: true },
});
Traverse sequentially by nextWordId.
