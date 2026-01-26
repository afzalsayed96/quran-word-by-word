import { PrismaClient } from '@prisma/client';
import * as dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();

async function getTop2WordCombinations() {
  try {
    console.log('╔════════════════════════════════════════════════════════╗');
    console.log('║     Top 50 Most Frequent 2-Word Combinations          ║');
    console.log('╚════════════════════════════════════════════════════════╝\n');

    // Get all word occurrences ordered by globalIndex
    const allOccurrences = await prisma.wordOccurrence.findMany({
      orderBy: { globalIndex: 'asc' },
      include: { word: true },
    });

    console.log(`Processing ${allOccurrences.length} words to find bigrams...`);

    // Create bigrams and count them
    const bigramMap = new Map<string, { count: number; word1: string; word2: string; word1Uthmani: string; word2Uthmani: string }>();

    for (let i = 0; i < allOccurrences.length - 1; i++) {
      const current = allOccurrences[i];
      const next = allOccurrences[i + 1];

      // Create a unique key for the bigram
      const key = `${current.wordId}_${next.wordId}`;

      if (bigramMap.has(key)) {
        const entry = bigramMap.get(key)!;
        entry.count++;
      } else {
        bigramMap.set(key, {
          count: 1,
          word1: current.word.lemma || current.word.textUthmani,
          word2: next.word.lemma || next.word.textUthmani,
          word1Uthmani: current.word.textUthmani,
          word2Uthmani: next.word.textUthmani,
        });
      }
    }

    // Sort by frequency
    const sortedBigrams = Array.from(bigramMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 50);

    console.log(`Found ${bigramMap.size} unique bigrams\n`);

    // Display in formatted table
    console.log('┌────┬──────────────┬──────────────┬──────────────┬──────────────┬───────┐');
    console.log('│ #  │  Word 1 (U)  │  Word 2 (U)  │ Word 1 (Lem) │ Word 2 (Lem) │ Count │');
    console.log('├────┼──────────────┼──────────────┼──────────────┼──────────────┼───────┤');

    for (let i = 0; i < sortedBigrams.length; i++) {
      const bigram = sortedBigrams[i];
      const rankStr = (i + 1).toString().padEnd(3);
      const w1uthStr = bigram.word1Uthmani.substring(0, 12).padEnd(12);
      const w2uthStr = bigram.word2Uthmani.substring(0, 12).padEnd(12);
      const w1lemStr = bigram.word1.substring(0, 12).padEnd(12);
      const w2lemStr = bigram.word2.substring(0, 12).padEnd(12);
      const countStr = bigram.count.toString().padStart(5);

      console.log(
        `│ ${rankStr}│ ${w1uthStr} │ ${w2uthStr} │ ${w1lemStr} │ ${w2lemStr} │${countStr} │`
      );
    }

    console.log('└────┴──────────────┴──────────────┴──────────────┴──────────────┴───────┘\n');

    // Summary statistics
    const totalBigrams = allOccurrences.length - 1;
    const totalOccurrences = sortedBigrams.reduce((sum, b) => sum + b.count, 0);
    const averageCount = Math.round(totalOccurrences / sortedBigrams.length);
    const maxCount = sortedBigrams[0].count;
    const minCount = sortedBigrams[sortedBigrams.length - 1].count;

    console.log('📊 SUMMARY STATISTICS');
    console.log('─'.repeat(55));
    console.log(`Total possible bigrams:   ${totalBigrams.toLocaleString()}`);
    console.log(`Unique bigrams found:     ${bigramMap.size.toLocaleString()}`);
    console.log(`Top 50 total occurrences: ${totalOccurrences.toLocaleString()}`);
    console.log(`Most frequent count:      ${maxCount.toLocaleString()}`);
    console.log(`50th most frequent:       ${minCount.toLocaleString()}`);
    console.log(`Average count (top 50):   ${averageCount.toLocaleString()}`);
    console.log();

    // Percentage coverage
    const percentageOfTotal = ((totalOccurrences / totalBigrams) * 100).toFixed(2);
    console.log(`Coverage: Top 50 bigrams cover ${percentageOfTotal}% of all consecutive word pairs`);
    console.log();

  } catch (error) {
    console.error('Error:', error);
  } finally {
    await prisma.$disconnect();
  }
}

getTop2WordCombinations();
