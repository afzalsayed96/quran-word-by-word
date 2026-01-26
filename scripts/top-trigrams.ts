import { PrismaClient } from '@prisma/client';
import * as dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();

async function getTop3WordCombinations() {
  try {
    console.log('╔════════════════════════════════════════════════════════╗');
    console.log('║     Top 50 Most Frequent 3-Word Combinations          ║');
    console.log('╚════════════════════════════════════════════════════════╝\n');

    // Get all word occurrences ordered by globalIndex
    const allOccurrences = await prisma.wordOccurrence.findMany({
      orderBy: { globalIndex: 'asc' },
      include: { word: true },
    });

    console.log(`Processing ${allOccurrences.length} words to find trigrams...`);

    // Create trigrams and count them
    const trigramMap = new Map<string, { count: number; word1: string; word2: string; word3: string; word1Uthmani: string; word2Uthmani: string; word3Uthmani: string }>();

    for (let i = 0; i < allOccurrences.length - 2; i++) {
      const current = allOccurrences[i];
      const next = allOccurrences[i + 1];
      const nextNext = allOccurrences[i + 2];

      // Create a unique key for the trigram
      const key = `${current.wordId}_${next.wordId}_${nextNext.wordId}`;

      if (trigramMap.has(key)) {
        const entry = trigramMap.get(key)!;
        entry.count++;
      } else {
        trigramMap.set(key, {
          count: 1,
          word1: current.word.lemma || current.word.textUthmani,
          word2: next.word.lemma || next.word.textUthmani,
          word3: nextNext.word.lemma || nextNext.word.textUthmani,
          word1Uthmani: current.word.textUthmani,
          word2Uthmani: next.word.textUthmani,
          word3Uthmani: nextNext.word.textUthmani,
        });
      }
    }

    // Sort by frequency
    const sortedTrigrams = Array.from(trigramMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 50);

    console.log(`Found ${trigramMap.size} unique trigrams\n`);

    // Display in formatted table
    console.log('┌────┬────────────┬────────────┬────────────┬────────────┬────────────┬────────────┬───────┐');
    console.log('│ #  │  Word 1 U  │  Word 2 U  │  Word 3 U  │ Word 1 Lem │ Word 2 Lem │ Word 3 Lem │ Count │');
    console.log('├────┼────────────┼────────────┼────────────┼────────────┼────────────┼────────────┼───────┤');

    for (let i = 0; i < sortedTrigrams.length; i++) {
      const trigram = sortedTrigrams[i];
      const rankStr = (i + 1).toString().padEnd(3);
      const w1uthStr = trigram.word1Uthmani.substring(0, 10).padEnd(10);
      const w2uthStr = trigram.word2Uthmani.substring(0, 10).padEnd(10);
      const w3uthStr = trigram.word3Uthmani.substring(0, 10).padEnd(10);
      const w1lemStr = trigram.word1.substring(0, 10).padEnd(10);
      const w2lemStr = trigram.word2.substring(0, 10).padEnd(10);
      const w3lemStr = trigram.word3.substring(0, 10).padEnd(10);
      const countStr = trigram.count.toString().padStart(5);

      console.log(
        `│ ${rankStr}│ ${w1uthStr} │ ${w2uthStr} │ ${w3uthStr} │ ${w1lemStr} │ ${w2lemStr} │ ${w3lemStr} │${countStr} │`
      );
    }

    console.log('└────┴────────────┴────────────┴────────────┴────────────┴────────────┴────────────┴───────┘\n');

    // Summary statistics
    const totalTrigrams = allOccurrences.length - 2;
    const totalOccurrences = sortedTrigrams.reduce((sum, t) => sum + t.count, 0);
    const averageCount = Math.round(totalOccurrences / sortedTrigrams.length);
    const maxCount = sortedTrigrams[0].count;
    const minCount = sortedTrigrams[sortedTrigrams.length - 1].count;

    console.log('📊 SUMMARY STATISTICS');
    console.log('─'.repeat(55));
    console.log(`Total possible trigrams:  ${totalTrigrams.toLocaleString()}`);
    console.log(`Unique trigrams found:    ${trigramMap.size.toLocaleString()}`);
    console.log(`Top 50 total occurrences: ${totalOccurrences.toLocaleString()}`);
    console.log(`Most frequent count:      ${maxCount.toLocaleString()}`);
    console.log(`50th most frequent:       ${minCount.toLocaleString()}`);
    console.log(`Average count (top 50):   ${averageCount.toLocaleString()}`);
    console.log();

    // Percentage coverage
    const percentageOfTotal = ((totalOccurrences / totalTrigrams) * 100).toFixed(2);
    console.log(`Coverage: Top 50 trigrams cover ${percentageOfTotal}% of all 3-word sequences`);
    console.log();

  } catch (error) {
    console.error('Error:', error);
  } finally {
    await prisma.$disconnect();
  }
}

getTop3WordCombinations();
