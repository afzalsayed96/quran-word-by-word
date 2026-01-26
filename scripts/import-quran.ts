import fs from 'fs';
import path from 'path';
import { parse } from 'csv-parse';
import { PrismaClient } from '@prisma/client';
import * as dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();

type CsvRow = {
  chapter_id: string;
  verse_id: string;
  token_id: string;
  uthmani_token: string;
  imlaai_token?: string;
  root?: string;
  lemma?: string;
  features?: string;
  [key: string]: any;
};

function readCsv(csvPath: string): Promise<CsvRow[]> {
  return new Promise((resolve, reject) => {
    const rows: CsvRow[] = [];
    fs.createReadStream(csvPath)
      .pipe(parse({
        columns: true,
        trim: true,
        delimiter: '\t',
        relax_column_count: true,
      }))
      .on('data', (record: any) => {
        rows.push(record as CsvRow);
      })
      .on('end', () => resolve(rows))
      .on('error', (err: any) => reject(err));
  });
}

async function importRows(rows: CsvRow[]) {
  console.log(`Importing ${rows.length} rows...`);

  const lexicon = new Map<string, number>();
  const occurrenceInserts: any[] = [];
  let globalIndex = 1;

  // First pass: collect all word data and build lexicon
  const wordMap = new Map<string, any>();
  for (const row of rows) {
    const textUthmani = row.uthmani_token;
    const textImlaai = row.imlaai_token || null;
    const root = row.root || null;
    const lemma = row.lemma || null;

    let morphology: any = null;
    if (row.features) {
      try {
        morphology = JSON.parse(row.features);
      } catch {
        morphology = row.features;
      }
    }

    const lexKey = `${textUthmani}|${lemma ?? ''}|${root ?? ''}|${JSON.stringify(morphology)}`;

    if (!wordMap.has(lexKey)) {
      wordMap.set(lexKey, {
        textUthmani,
        textImlaai: textImlaai || undefined,
        root: root || undefined,
        lemma: lemma || undefined,
        morphology,
      });
    }
  }

  // Insert all words in batch
  console.log(`Creating ${wordMap.size} unique words...`);
  for (const [lexKey, wordData] of wordMap) {
    const created = await prisma.word.create({
      data: wordData,
    });
    lexicon.set(lexKey, created.id);
  }

  // Second pass: prepare occurrences
  console.log('Preparing word occurrences...');
  for (const row of rows) {
    const surah = parseInt(row.chapter_id, 10);
    const ayah = parseInt(row.verse_id, 10);
    const wordIndex = parseInt(row.token_id, 10);
    const textUthmani = row.uthmani_token;
    const lemma = row.lemma || null;
    const root = row.root || null;

    let morphology: any = null;
    if (row.features) {
      try {
        morphology = JSON.parse(row.features);
      } catch {
        morphology = row.features;
      }
    }

    const lexKey = `${textUthmani}|${lemma ?? ''}|${root ?? ''}|${JSON.stringify(morphology)}`;
    const wordId = lexicon.get(lexKey);

    occurrenceInserts.push({
      wordId,
      surah,
      ayah,
      wordIndex,
      globalIndex,
    });

    globalIndex += 1;
  }

  // Insert occurrences in batches
  const BATCH_SIZE = 1000;
  console.log(`Inserting ${occurrenceInserts.length} word occurrences...`);
  for (let i = 0; i < occurrenceInserts.length; i += BATCH_SIZE) {
    const batch = occurrenceInserts.slice(i, i + BATCH_SIZE);
    try {
      await prisma.wordOccurrence.createMany({
        data: batch,
      });
    } catch (e: any) {
      // If unique constraint fails, try one by one with skip
      for (const item of batch) {
        await prisma.wordOccurrence.create({
          data: item,
        }).catch(() => {
          // Skip duplicates
        });
      }
    }
    const progress = Math.min(i + BATCH_SIZE, occurrenceInserts.length);
    console.log(`  ${progress}/${occurrenceInserts.length} inserted`);
  }

  console.log('Import complete');
}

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

async function main() {
  const csvPath = '/Users/afzal/projects/quranic/Quranic_UTF8.csv';

  // 1. Read CSV
  const rows: CsvRow[] = await readCsv(csvPath);

  // 2. Import data into DB
  await importRows(rows);

  // 3. Populate navigation fields
  console.log('Populating navigation fields...');
  await populatePrevNextWords();
  await populatePrevNextOccurrences();

  console.log('All done!');
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
