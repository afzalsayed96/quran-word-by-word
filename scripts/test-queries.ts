import { PrismaClient } from '@prisma/client';
import * as dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();

async function testQueries() {
  try {
    // Query 1: Get word count
    console.log('\n=== Query 1: Total word count ===');
    const wordCount = await prisma.word.count();
    console.log(`Total unique words: ${wordCount}`);

    // Query 2: Get occurrence count
    console.log('\n=== Query 2: Total occurrences ===');
    const occurrenceCount = await prisma.wordOccurrence.count();
    console.log(`Total word occurrences: ${occurrenceCount}`);

    // Query 3: Words in Ayah 255 of Surah 2 (Al-Kursi)
    console.log('\n=== Query 3: Words in Surah 2, Ayah 255 (Al-Kursi) ===');
    const kursiWords = await prisma.wordOccurrence.findMany({
      where: { surah: 2, ayah: 255 },
      orderBy: { wordIndex: 'asc' },
      include: { word: true },
    });
    console.log(`Found ${kursiWords.length} words:`);
    kursiWords.forEach((wo) => {
      console.log(`  [${wo.wordIndex}] ${wo.word.textUthmani} (ID: ${wo.word.id})`);
    });

    // Query 4: All occurrences of root "ك-ت-ب" (to write)
    console.log('\n=== Query 4: All occurrences of root "ك-ت-ب" ===');
    const ktbOccurrences = await prisma.wordOccurrence.findMany({
      where: {
        word: {
          root: 'ك-ت-ب',
        },
      },
      orderBy: { globalIndex: 'asc' },
      include: { word: true },
      take: 10,
    });
    console.log(`Found ${Math.min(10, ktbOccurrences.length)} occurrences (showing first 10):`);
    ktbOccurrences.forEach((wo) => {
      console.log(`  Surah ${wo.surah}:${wo.ayah}[${wo.wordIndex}] - "${wo.word.textUthmani}" (Global: ${wo.globalIndex})`);
    });

    // Query 5: Words with lemma containing "الله" (Allah)
    console.log('\n=== Query 5: Words with lemma "الله" ===');
    const allahWords = await prisma.word.findMany({
      where: {
        lemma: {
          contains: 'الله',
        },
      },
      take: 5,
    });
    console.log(`Found ${allahWords.length} words (showing first 5):`);
    allahWords.forEach((w) => {
      console.log(`  ${w.textUthmani} (Lemma: ${w.lemma})`);
    });

    // Query 6: Navigate through occurrences using prevWordId/nextWordId
    console.log('\n=== Query 6: Sequential navigation (first 5 words globally) ===');
    const firstOccurrence = await prisma.wordOccurrence.findFirst({
      where: { globalIndex: 1 },
      include: { word: true },
    });
    
    if (firstOccurrence) {
      let current = firstOccurrence;
      let count = 0;
      while (current && count < 5) {
        console.log(`  [${current.globalIndex}] ${current.word.textUthmani}`);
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
    }

    // Query 7: Get all occurrences of a specific word
    console.log('\n=== Query 7: All occurrences of "بسم" (Bismillah) ===');
    const bismillahOccurrences = await prisma.wordOccurrence.findMany({
      where: {
        word: {
          textUthmani: 'بسم',
        },
      },
      orderBy: { globalIndex: 'asc' },
      include: { word: true },
    });
    console.log(`Found ${bismillahOccurrences.length} occurrences:`);
    bismillahOccurrences.forEach((wo) => {
      console.log(`  Surah ${wo.surah}:${wo.ayah}[${wo.wordIndex}]`);
    });

    // Query 8: Most common roots
    console.log('\n=== Query 8: Most common roots (sample) ===');
    const allWords = await prisma.word.findMany({
      where: {
        root: {
          not: null,
        },
      },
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
    
    console.log('Top 10 roots:');
    topRoots.forEach(([root, count], idx) => {
      console.log(`  ${idx + 1}. ${root} (${count} words)`);
    });

  } catch (error) {
    console.error('Error:', error);
  } finally {
    await prisma.$disconnect();
  }
}

testQueries();
