import express from "express";
import cors from "cors";
import { PrismaClient } from "@prisma/client";

const app = express();
const prisma = new PrismaClient();

// Middleware
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;

// Health check
app.get("/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// Get all words in a specific ayah (surah:ayah)
app.get("/api/surah/:s/ayah/:a", async (req, res) => {
  try {
    const surah = parseInt(req.params.s);
    const ayah = parseInt(req.params.a);

    const words = await prisma.wordOccurrence.findMany({
      where: {
        surah,
        ayah,
      },
      include: {
        word: true,
      },
      orderBy: {
        wordIndex: "asc",
      },
    });

    if (words.length === 0) {
      return res.json([]);
    }

    res.json(
      words.map((occ) => ({
        id: occ.id,
        surah: occ.surah,
        ayah: occ.ayah,
        wordIndex: occ.wordIndex,
        word: {
          id: occ.word.id,
          textUthmani: occ.word.textUthmani,
          textImlaai: occ.word.textImlaai,
          root: occ.word.root,
          lemma: occ.word.lemma,
          morphology: occ.word.morphology,
        },
      }))
    );
  } catch (error) {
    console.error("Error fetching ayah:", error);
    res.status(500).json({ error: "Failed to fetch ayah" });
  }
});

// Search for words by text, root, or lemma
app.get("/api/search", async (req, res) => {
  try {
    const query = req.query.q as string;

    if (!query || query.length === 0) {
      return res.json([]);
    }

    const searchTerm = query.toLowerCase();

    // Search in text, root, or lemma
    const words = await prisma.word.findMany({
      where: {
        OR: [
          {
            textUthmani: {
              contains: query,
            },
          },
          {
            textImlaai: {
              contains: searchTerm,
            },
          },
          {
            root: {
              contains: searchTerm,
            },
          },
          {
            lemma: {
              contains: searchTerm,
            },
          },
        ],
      },
      take: 50,
    });

    // Get first occurrence of each unique word
    const occurrences = await Promise.all(
      words.map(async (word) => {
        const firstOcc = await prisma.wordOccurrence.findFirst({
          where: {
            wordId: word.id,
          },
          orderBy: [{ surah: "asc" }, { ayah: "asc" }, { wordIndex: "asc" }],
        });

        return {
          id: firstOcc?.id || 0,
          surah: firstOcc?.surah || 0,
          ayah: firstOcc?.ayah || 0,
          wordIndex: firstOcc?.wordIndex || 0,
          word: {
            id: word.id,
            textUthmani: word.textUthmani,
            textImlaai: word.textImlaai,
            root: word.root,
            lemma: word.lemma,
            morphology: word.morphology,
          },
        };
      })
    );

    res.json(occurrences.filter((occ) => occ.id > 0));
  } catch (error) {
    console.error("Error searching:", error);
    res.status(500).json({ error: "Failed to search" });
  }
});

// Get all occurrences of a word by its root
app.get("/api/occurrences/root/:root", async (req, res) => {
  try {
    const root = req.params.root;

    const occurrences = await prisma.wordOccurrence.findMany({
      where: {
        word: {
          root: root,
        },
      },
      include: {
        word: true,
      },
      orderBy: [{ surah: "asc" }, { ayah: "asc" }, { wordIndex: "asc" }],
      take: 500,
    });

    res.json(
      occurrences.map((occ) => ({
        id: occ.id,
        surah: occ.surah,
        ayah: occ.ayah,
        wordIndex: occ.wordIndex,
        word: {
          id: occ.word.id,
          textUthmani: occ.word.textUthmani,
          textImlaai: occ.word.textImlaai,
          root: occ.word.root,
          lemma: occ.word.lemma,
          morphology: occ.word.morphology,
        },
      }))
    );
  } catch (error) {
    console.error("Error fetching occurrences by root:", error);
    res.status(500).json({ error: "Failed to fetch occurrences" });
  }
});

// Get specific word details
app.get("/api/words/:id", async (req, res) => {
  try {
    const wordId = parseInt(req.params.id);

    const word = await prisma.word.findUnique({
      where: {
        id: wordId,
      },
    });

    if (!word) {
      return res.status(404).json({ error: "Word not found" });
    }

    // Get occurrence count
    const count = await prisma.wordOccurrence.count({
      where: {
        wordId: wordId,
      },
    });

    res.json({
      id: word.id,
      textUthmani: word.textUthmani,
      textImlaai: word.textImlaai,
      root: word.root,
      lemma: word.lemma,
      morphology: word.morphology,
      occurrenceCount: count,
    });
  } catch (error) {
    console.error("Error fetching word:", error);
    res.status(500).json({ error: "Failed to fetch word" });
  }
});

// Get statistics about roots
app.get("/api/stats/roots", async (req, res) => {
  try {
    const stats = await prisma.word.groupBy({
      by: ["root"],
      where: {
        root: {
          not: null,
        },
      },
      _count: {
        id: true,
      },
      orderBy: {
        _count: {
          id: "desc",
        },
      },
      take: 100,
    });

    res.json(
      stats.map((stat) => ({
        root: stat.root,
        count: stat._count.id,
      }))
    );
  } catch (error) {
    console.error("Error fetching stats:", error);
    res.status(500).json({ error: "Failed to fetch stats" });
  }
});

// Error handling middleware
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Quran API Server running on http://localhost:${PORT}`);
  console.log(`📚 Database connected at ${process.env.DATABASE_URL || "dev.db"}`);
});

// Graceful shutdown
process.on("SIGINT", async () => {
  await prisma.$disconnect();
  process.exit(0);
});
