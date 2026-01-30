import axios from 'axios';

const API_BASE = 'http://localhost:3000/api';

export const api = axios.create({
  baseURL: API_BASE,
});

export interface Word {
  id: number;
  textUthmani: string;
  textImlaai: string;
  root: string;
  lemma: string;
  morphology?: string;
}

export interface WordOccurrence {
  id: number;
  surah: number;
  ayah: number;
  wordIndex: number;
  word: Word;
}

export interface AyahWords {
  words: WordOccurrence[];
}

// Get all words in a specific ayah
export const fetchAyah = async (surah: number, ayah: number): Promise<WordOccurrence[]> => {
  try {
    const { data } = await api.get<WordOccurrence[]>(`/surah/${surah}/ayah/${ayah}`);
    return data;
  } catch {
    return [];
  }
};

// Search for words
export const searchWords = async (query: string): Promise<WordOccurrence[]> => {
  if (!query.trim()) return [];
  try {
    const { data } = await api.get<WordOccurrence[]>('/search', { params: { q: query } });
    return data;
  } catch {
    return [];
  }
};

// Get all occurrences of a specific root
export const fetchOccurrencesByRoot = async (root: string): Promise<WordOccurrence[]> => {
  try {
    const { data } = await api.get<WordOccurrence[]>(`/occurrences/root/${root}`);
    return data;
  } catch {
    return [];
  }
};

// Get word details
export const fetchWord = async (id: number): Promise<Word | null> => {
  try {
    const { data } = await api.get<Word>(`/words/${id}`);
    return data;
  } catch {
    return null;
  }
};

// Get root statistics
export const fetchRootStats = async (): Promise<{ root: string; count: number }[]> => {
  try {
    const { data } = await api.get<{ root: string; count: number }[]>('/stats/roots');
    return data;
  } catch {
    return [];
  }
};
