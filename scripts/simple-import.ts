import fs from 'fs';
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

async function main() {
  const csvPath = '/Users/afzal/projects/quranic/Quranic_UTF8.csv';

  console.log('Reading CSV...');
  const rows = await readCsv(csvPath);
  console.log(`Read ${rows.length} rows`);

  console.log('Collecting unique words...');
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

  console.log(`Found ${wordMap.size} unique words`);
  console.log(`Creating words in database...`);

  let created = 0;
  for (const [lexKey, wordData] of wordMap) {
    await prisma.word.create({
      data: wordData,
    });
    created++;
    if (created % 1000 === 0) {
      console.log(`  ${created}/${wordMap.size} created`);
    }
  }

  console.log(`All ${created} words created!`);

  // Show some stats
  const wordCount = await prisma.word.count();
  console.log(`\nDatabase now has ${wordCount} words`);

  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
