import { PrismaClient } from '@prisma/client';
import * as dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();

async function getTopWordsWithLemma() {
  try {
    console.log('╔════════════════════════════════════════════════════════╗');
    console.log('║   Top 50 Most Frequent Words with Valid Lemma         ║');
    console.log('╚════════════════════════════════════════════════════════╝\n');

    // Get all word occurrences grouped by wordId
    const allGrouped = await prisma.wordOccurrence.groupBy({
      by: ['wordId'],
      _count: {
        id: true,
      },
      orderBy: {
        _count: {
          id: 'desc',
        },
      },
    });

    // Fetch word details and filter for valid lemmas
    const wordsWithValidLemma = [];
    for (const stat of allGrouped) {
      const word = await prisma.word.findUnique({
        where: { id: stat.wordId },
      });

      // Check if lemma is valid (not null, not "_", not empty)
      if (word && word.lemma && word.lemma !== '_' && word.lemma.trim() !== '') {
        wordsWithValidLemma.push({
          wordId: stat.wordId,
          word: word.textUthmani,
          imlaai: word.textImlaai || '',
          root: word.root || '—',
          lemma: word.lemma,
          count: stat._count.id,
        });

        if (wordsWithValidLemma.length >= 50) break;
      }
    }

    // Display in formatted table
    console.log('┌────┬──────────────┬──────────────┬──────────┬──────────────┬───────┐');
    console.log('│ #  │   Uthmani    │   Imlaai     │   Root   │    Lemma     │ Count │');
    console.log('├────┼──────────────┼──────────────┼──────────┼──────────────┼───────┤');

    for (let i = 0; i < wordsWithValidLemma.length; i++) {
      const w = wordsWithValidLemma[i];
      const rankStr = (i + 1).toString().padEnd(3);
      const wordStr = w.word.padEnd(12);
      const imlaaiStr = w.imlaai.padEnd(12);
      const rootStr = w.root.padEnd(8);
      const lemmaStr = w.lemma.substring(0, 12).padEnd(12);
      const countStr = w.count.toString().padStart(5);

      console.log(
        `│ ${rankStr}│ ${wordStr} │ ${imlaaiStr} │ ${rootStr} │ ${lemmaStr} │${countStr} │`
      );
    }

    console.log('└────┴──────────────┴──────────────┴──────────┴──────────────┴───────┘\n');

    // Summary statistics
    const totalOccurrences = wordsWithValidLemma.reduce((sum, w) => sum + w.count, 0);
    const averageCount = Math.round(totalOccurrences / wordsWithValidLemma.length);
    const maxCount = wordsWithValidLemma[0].count;
    const minCount = wordsWithValidLemma[wordsWithValidLemma.length - 1].count;

    console.log('📊 SUMMARY STATISTICS');
    console.log('─'.repeat(55));
    console.log(`Total words displayed:    ${wordsWithValidLemma.length}`);
    console.log(`Total occurrences (top 50): ${totalOccurrences.toLocaleString()}`);
    console.log(`Most frequent count:      ${maxCount.toLocaleString()}`);
    console.log(`50th most frequent:       ${minCount.toLocaleString()}`);
    console.log(`Average count (top 50):   ${averageCount.toLocaleString()}`);
    console.log();

    // Additional insights
    const totalWords = await prisma.wordOccurrence.count();
    const percentageOfTotal = ((totalOccurrences / totalWords) * 100).toFixed(2);
    console.log(`Coverage: Top 50 words with lemma cover ${percentageOfTotal}% of all occurrences`);
    console.log();

    // Lemma diversity
    const uniqueLemmas = new Set(wordsWithValidLemma.map(w => w.lemma));
    console.log(`Unique lemmas: ${uniqueLemmas.size}`);
    console.log();

  } catch (error) {
    console.error('Error:', error);
  } finally {
    await prisma.$disconnect();
  }
}

getTopWordsWithLemma();
