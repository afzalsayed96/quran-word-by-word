import { PrismaClient } from '@prisma/client';
import * as dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();

async function getTopWords() {
  try {
    console.log('╔════════════════════════════════════════════════════════╗');
    console.log('║          Top 50 Most Frequent Words in Quran          ║');
    console.log('╚════════════════════════════════════════════════════════╝\n');

    // Get top 50 most frequent words
    const topWords = await prisma.wordOccurrence.groupBy({
      by: ['wordId'],
      _count: {
        id: true,
      },
      orderBy: {
        _count: {
          id: 'desc',
        },
      },
      take: 50,
    });

    // Fetch word details for each top word
    const wordsWithDetails = await Promise.all(
      topWords.map(async (stat) => {
        const word = await prisma.word.findUnique({
          where: { id: stat.wordId },
        });
        return {
          rank: 0, // will be set in the loop
          word: word?.textUthmani || 'Unknown',
          imlaai: word?.textImlaai || '',
          root: word?.root || '—',
          lemma: word?.lemma || '—',
          count: stat._count.id,
        };
      })
    );

    // Set ranks
    wordsWithDetails.forEach((w, i) => {
      w.rank = i + 1;
    });

    // Display in formatted table
    console.log('┌────┬──────────────┬──────────────┬──────────┬──────────┬───────┐');
    console.log('│ #  │   Uthmani    │   Imlaai     │   Root   │  Lemma   │ Count │');
    console.log('├────┼──────────────┼──────────────┼──────────┼──────────┼───────┤');

    for (const w of wordsWithDetails) {
      const rankStr = w.rank.toString().padEnd(3);
      const wordStr = w.word.padEnd(12);
      const imlaaiStr = w.imlaai.padEnd(12);
      const rootStr = w.root.padEnd(8);
      const lemmaStr = w.lemma.substring(0, 8).padEnd(8);
      const countStr = w.count.toString().padStart(5);

      console.log(
        `│ ${rankStr}│ ${wordStr} │ ${imlaaiStr} │ ${rootStr} │ ${lemmaStr} │${countStr} │`
      );
    }

    console.log('└────┴──────────────┴──────────────┴──────────┴──────────┴───────┘\n');

    // Summary statistics
    const totalOccurrences = wordsWithDetails.reduce((sum, w) => sum + w.count, 0);
    const averageCount = Math.round(totalOccurrences / wordsWithDetails.length);
    const maxCount = wordsWithDetails[0].count;
    const minCount = wordsWithDetails[wordsWithDetails.length - 1].count;

    console.log('📊 SUMMARY STATISTICS');
    console.log('─'.repeat(55));
    console.log(`Total words displayed:    ${wordsWithDetails.length}`);
    console.log(`Total occurrences (top 50): ${totalOccurrences.toLocaleString()}`);
    console.log(`Most frequent count:      ${maxCount.toLocaleString()}`);
    console.log(`50th most frequent:       ${minCount.toLocaleString()}`);
    console.log(`Average count (top 50):   ${averageCount.toLocaleString()}`);
    console.log();

    // Additional insights
    const totalWords = await prisma.wordOccurrence.count();
    const percentageOfTotal = ((totalOccurrences / totalWords) * 100).toFixed(2);
    console.log(`Coverage: Top 50 words cover ${percentageOfTotal}% of all occurrences`);
    console.log();

  } catch (error) {
    console.error('Error:', error);
  } finally {
    await prisma.$disconnect();
  }
}

getTopWords();
