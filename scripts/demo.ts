import { PrismaClient } from '@prisma/client';
import * as dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();

async function comprehensiveDemo() {
  console.log('╔════════════════════════════════════════════════════════╗');
  console.log('║        Quranic Database - Comprehensive Demo           ║');
  console.log('╚════════════════════════════════════════════════════════╝\n');

  try {
    // 1. Database Statistics
    console.log('📊 DATABASE STATISTICS');
    console.log('─'.repeat(55));
    const wordCount = await prisma.word.count();
    const occurrenceCount = await prisma.wordOccurrence.count();
    const uniqueRoots = await prisma.word.findMany({
      where: { root: { not: null } },
      distinct: ['root'],
      select: { root: true },
    });

    console.log(`Total unique words:        ${wordCount.toLocaleString()}`);
    console.log(`Total word occurrences:    ${occurrenceCount.toLocaleString()}`);
    console.log(`Unique roots:              ${uniqueRoots.length.toLocaleString()}`);
    console.log();

    // 2. Surah Statistics
    console.log('📖 SURAH ANALYSIS');
    console.log('─'.repeat(55));
    const surahStats = await prisma.wordOccurrence.groupBy({
      by: ['surah'],
      _count: true,
      orderBy: { _count: { surah: 'desc' } },
      take: 5,
    });

    console.log('Top 5 longest Surahs:');
    for (const stat of surahStats) {
      console.log(`  Surah ${stat.surah.toString().padEnd(3)} - ${stat._count} words`);
    }
    console.log();

    // 3. Word Distribution
    console.log('📈 WORD FREQUENCY');
    console.log('─'.repeat(55));
    const mostFrequentWords = await prisma.wordOccurrence.groupBy({
      by: ['wordId'],
      _count: true,
      orderBy: { _count: { wordId: 'desc' } },
      take: 10,
    });

    console.log('Most frequent words:');
    for (let i = 0; i < Math.min(5, mostFrequentWords.length); i++) {
      const stat = mostFrequentWords[i];
      const word = await prisma.word.findUnique({
        where: { id: stat.wordId },
      });
      console.log(`  ${(i + 1).toString().padEnd(2)}. "${word?.textUthmani}" appears ${stat._count} times`);
    }
    console.log();

    // 4. Specific Verse Analysis
    console.log('🕌 FATIHAH (OPENING CHAPTER) - Surah 1, Verse 1');
    console.log('─'.repeat(55));
    const fatihahWords = await prisma.wordOccurrence.findMany({
      where: { surah: 1, ayah: 1 },
      orderBy: { wordIndex: 'asc' },
      include: { word: true },
    });

    console.log('Words in sequence:');
    let textString = '';
    for (const wo of fatihahWords) {
      textString += wo.word.textUthmani + ' ';
    }
    console.log(`  "${textString.trim()}"`);
    console.log();

    // 5. Navigation Example
    console.log('🔗 SEQUENTIAL NAVIGATION EXAMPLE');
    console.log('─'.repeat(55));
    const firstWord = await prisma.wordOccurrence.findFirst({
      where: { globalIndex: 1 },
      include: { word: true },
    });

    console.log('First 10 words of the Quran:');
    let current = firstWord;
    let count = 0;
    while (current && count < 10) {
      console.log(`  [${current.globalIndex}] ${current.word.textUthmani} (Surah ${current.surah}:${current.ayah})`);
      if (current.nextWordId) {
        current = await prisma.wordOccurrence.findUnique({
          where: { id: current.nextWordId },
          include: { word: true },
        });
      } else {
        current = null;
      }
      count++;
    }
    console.log();

    // 6. Root-Based Search
    console.log('🌳 ROOT-BASED SEARCH');
    console.log('─'.repeat(55));
    console.log('Example: Searching for root "Rsw" (to draw, depict)');
    const rootWords = await prisma.wordOccurrence.findMany({
      where: {
        word: {
          root: 'Rsw',
        },
      },
      include: { word: true },
      take: 5,
    });

    if (rootWords.length > 0) {
      console.log(`Found ${rootWords.length} occurrences:`);
      for (const wo of rootWords.slice(0, 3)) {
        console.log(`  "${wo.word.textUthmani}" in Surah ${wo.surah}:${wo.ayah}[${wo.wordIndex}]`);
      }
    } else {
      console.log('No occurrences found.');
    }
    console.log();

    // 7. Word Occurrence Chain
    console.log('🔀 WORD OCCURRENCE CHAIN');
    console.log('─'.repeat(55));
    console.log('Example: All occurrences of "الله" (Allah)');
    const allahWord = await prisma.word.findFirst({
      where: {
        textUthmani: 'ٱللَّهُ',
      },
    });

    if (allahWord) {
      const allahOccurrences = await prisma.wordOccurrence.findMany({
        where: { wordId: allahWord.id },
        orderBy: { globalIndex: 'asc' },
        take: 5,
      });
      console.log(`First 5 occurrences of "ٱللَّهُ":`);
      for (const wo of allahOccurrences) {
        console.log(`  Surah ${wo.surah}:${wo.ayah}[${wo.wordIndex}] (Global: ${wo.globalIndex})`);
      }
      console.log();
    }

    // 8. Morphological Data
    console.log('🔤 MORPHOLOGICAL DATA EXAMPLE');
    console.log('─'.repeat(55));
    const wordWithMorph = await prisma.word.findFirst({
      where: {
        morphology: {
          not: null,
        },
      },
    });

    if (wordWithMorph && wordWithMorph.morphology) {
      console.log(`Word: "${wordWithMorph.textUthmani}"`);
      console.log(`Root: ${wordWithMorph.root || 'N/A'}`);
      console.log(`Lemma: ${wordWithMorph.lemma || 'N/A'}`);
      console.log(`Morphology data available: ${typeof wordWithMorph.morphology === 'object' ? 'Yes (JSON)' : 'Text'}`);
    }
    console.log();

    // 9. Script Variants
    console.log('📝 SCRIPT VARIANTS');
    console.log('─'.repeat(55));
    const withImlaai = await prisma.word.findMany({
      where: {
        textImlaai: {
          not: null,
        },
      },
      take: 5,
    });

    if (withImlaai.length > 0) {
      console.log('Words with both Uthmani and Imlaai scripts:');
      for (const word of withImlaai) {
        console.log(`  Uthmani: "${word.textUthmani}" → Imlaai: "${word.textImlaai}"`);
      }
    }
    console.log();

    // 10. Database Performance
    console.log('⚡ PERFORMANCE METRICS');
    console.log('─'.repeat(55));
    const startTime = Date.now();

    // Time a complex query
    await prisma.wordOccurrence.findMany({
      where: {
        word: {
          root: { not: null },
        },
      },
      orderBy: { globalIndex: 'asc' },
    });

    const endTime = Date.now();
    console.log(`Complex query execution time: ${(endTime - startTime).toLocaleString()}ms`);
    console.log(`Database: SQLite (dev.db)`);
    console.log();

    console.log('╔════════════════════════════════════════════════════════╗');
    console.log('║            Demo Completed Successfully! ✅             ║');
    console.log('╚════════════════════════════════════════════════════════╝');

  } catch (error) {
    console.error('Error during demo:', error);
  } finally {
    await prisma.$disconnect();
  }
}

comprehensiveDemo();
