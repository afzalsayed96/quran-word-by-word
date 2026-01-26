# Quranic Database Project

A local Quran word database built with SQLite, Prisma, and TypeScript. This project provides efficient access to Quranic text with word-level indexing, morphological data, and navigation links.

## Project Structure

```
.
├── prisma/
│   ├── schema.prisma           # Prisma schema defining Word and WordOccurrence models
│   └── migrations/             # Database migrations
├── scripts/
│   ├── import-quran.ts        # Main import script for CSV data
│   ├── simple-import.ts       # Simplified version (words only)
│   └── test-queries.ts        # Example queries demonstrating database usage
├── Quranic.csv                # Original UTF-16LE encoded CSV (139,378 rows)
├── Quranic_UTF8.csv           # Converted UTF-8 version (processed)
├── dev.db                      # SQLite database file
├── .env                        # Environment variables
└── package.json               # NPM dependencies and scripts
```

## Database Schema

### Word Table
Stores unique word forms with linguistic data:
- `id`: Primary key
- `textUthmani`: Word in Uthmani script
- `textImlaai`: Word in Imlaai script (optional)
- `root`: Quranic root (3-letter consonant roots)
- `lemma`: Dictionary lemma
- `morphology`: Morphological features (JSON)
- Indexes on lemma, root, and textUthmani for fast lookups

### WordOccurrence Table
Records each instance of a word in the Quran:
- `id`: Primary key
- `wordId`: Foreign key to Word
- `surah`: Chapter number (1-114)
- `ayah`: Verse number
- `wordIndex`: Position within the verse (1-based)
- `globalIndex`: Position in entire Quran (1-based)
- `prevWordId`: ID of previous word in global sequence (navigation)
- `nextWordId`: ID of next word in global sequence (navigation)
- `prevOccurrenceId`: ID of previous occurrence of same word
- `nextOccurrenceId`: ID of next occurrence of same word
- Unique constraint on (surah, ayah, wordIndex)
- Indexes for efficient lookups

## Data Statistics

- **Total rows in CSV**: 139,376
- **Unique words**: 51,557
- **Word occurrences**: 93,557
- **Database file size**: ~8-10 MB

## Setup Instructions

### Prerequisites
- Node.js v20+
- npm

### Installation

```bash
# Install dependencies
npm install

# Set up database
npx prisma migrate deploy

# Import Quranic data
npm run import:quran

# Run test queries
npm run test:queries
```

## Available Scripts

```bash
# Import Quranic data from CSV
npm run import:quran

# Run example queries
npm run test:queries

# Open Prisma Studio (visual database explorer)
npx prisma studio

# Run migrations
npm run prisma:migrate
```

## Example Queries

### 1. Get All Words in a Verse
```typescript
const kursiWords = await prisma.wordOccurrence.findMany({
  where: { surah: 2, ayah: 255 },
  orderBy: { wordIndex: 'asc' },
  include: { word: true },
});
```

**Result**: Al-Kursi verse (Ayat Al-Kursi) contains 15 words including ٱللَّهُ (Allah), لَآ (there is not), إِلَٰهَ (a deity), etc.

### 2. Sequential Navigation
```typescript
const first = await prisma.wordOccurrence.findFirst({
  where: { globalIndex: 1 },
  include: { word: true },
});

// Navigate using nextWordId
let current = first;
while (current?.nextWordId) {
  console.log(current.word.textUthmani);
  current = await prisma.wordOccurrence.findUnique({
    where: { id: current.nextWordId },
    include: { word: true },
  });
}
```

**Result**: Traverse the Quran sequentially starting from the first word.

### 3. Find Words by Root
```typescript
const ktbOccurrences = await prisma.wordOccurrence.findMany({
  where: {
    word: {
      root: 'ك-ت-ب',  // Root: to write
    },
  },
  orderBy: { globalIndex: 'asc' },
  include: { word: true },
});
```

### 4. Get Most Common Roots
```typescript
const allWords = await prisma.word.findMany({
  where: { root: { not: null } },
  select: { root: true },
});

const rootCounts = new Map<string, number>();
allWords.forEach((w) => {
  if (w.root) {
    rootCounts.set(w.root, (rootCounts.get(w.root) || 0) + 1);
  }
});

const topRoots = Array.from(rootCounts.entries())
  .sort((a, b) => b[1] - a[1])
  .slice(0, 10);
```

**Top 10 roots in the Quran**:
1. `_` (3,773 words) - No root
2. `Aty` (454 words)
3. `Elm` (426 words)
4. `Amn` (424 words)
5. `qwm` (391 words)
6. `kwn` (337 words)
7. `kfr` (317 words)
8. `Ax*` (313 words)
9. `hdy` (300 words)
10. `qwl` (295 words)

### 5. Navigate Through Occurrences of Same Word
```typescript
const wordOccurrences = await prisma.wordOccurrence.findMany({
  where: { wordId: 177 },  // ٱللَّهُ (Allah)
  orderBy: { globalIndex: 'asc' },
});

// Navigate using prevOccurrenceId/nextOccurrenceId
let current = wordOccurrences[0];
while (current?.nextOccurrenceId) {
  current = await prisma.wordOccurrence.findUnique({
    where: { id: current.nextOccurrenceId },
  });
  console.log(`Surah ${current.surah}:${current.ayah}[${current.wordIndex}]`);
}
```

## CSV Mapping

The CSV file (`Quranic.csv`) is mapped as follows:

| CSV Column | Database Field | Notes |
|-----------|---------------|-------|
| `chapter_id` | `surah` | Chapter number (1-114) |
| `verse_id` | `ayah` | Verse number |
| `token_id` | `wordIndex` | Position in verse (0-based in CSV, 1-based in DB) |
| `uthmani_token` | `textUthmani` | Word in Uthmani script |
| `imlaai_token` | `textImlaai` | Word in Imlaai script (optional) |
| `root` | `root` | Three-letter root |
| `lemma` | `lemma` | Dictionary lemma |
| `features` | `morphology` | Morphological JSON data |

**Note**: The original CSV was UTF-16LE encoded. It was converted to UTF-8 (`Quranic_UTF8.csv`) for proper processing.

## Implementation Details

### Import Process

1. **CSV Reading**: Reads the Quranic_UTF8.csv file line by line
2. **Word Deduplication**: Collects unique words based on textUthmani + lemma + root + morphology
3. **Word Insertion**: Creates all unique Word records in the database
4. **Occurrence Insertion**: Inserts 139,376 WordOccurrence records in batches of 1,000
5. **Navigation Population**: 
   - Links sequential words via prevWordId/nextWordId
   - Links same-word occurrences via prevOccurrenceId/nextOccurrenceId

### Performance

- Total import time: ~2-3 minutes (depending on system)
- Word creation: ~10 seconds
- Occurrence insertion: ~40 seconds
- Navigation population: ~60-90 seconds

## Technologies Used

- **Database**: SQLite
- **ORM**: Prisma v6
- **Language**: TypeScript
- **CSV Parser**: csv-parse
- **Runtime**: Node.js

## References

- [Prisma Documentation](https://www.prisma.io/docs/)
- [Quran Text Data](https://github.com/mustafaquraish/quran-json)
- [Arabic Morphology](https://en.wikipedia.org/wiki/Arabic_morphology)

## Future Enhancements

- Add translation support
- Implement full-text search
- Add phonetic searching
- Support for tafsir (exegesis) data
- REST API for web applications
- GraphQL endpoint

## License

Data sourced from Quranic text corpus. Please refer to the original data source for licensing information.
