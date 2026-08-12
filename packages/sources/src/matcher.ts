/**
 * Eşleştirme motoru — docs/04-ses-kaynagi-ve-hukuk.md § 6.
 *
 * Senaryo A'nın tamamı buna dayanır: Spotify metadata'sından yola çıkıp başka
 * bir katalogda **doğru kaydı** bulmak. "Aynı isimli şarkı" yeterli değildir;
 * canlı kayıt, remix, cover, hızlandırılmış sürüm ve farklı remaster süreleri
 * sürekli yanlış eşleşme üretir.
 *
 * Fonksiyonlar saftır ve ağ kullanmaz — bu yüzden sahte adaylarla tam olarak
 * test edilebilirler.
 */

import type { TrackCandidate, TrackQuery } from '@cadence/core';

export interface MatchWeights {
  readonly isrc: number;
  readonly artist: number;
  readonly title: number;
  readonly duration: number;
  /** Sorguda geçmeyen her varyant anahtar kelimesi için düşülen puan. */
  readonly variantPenalty: number;
}

export const DEFAULT_WEIGHTS: MatchWeights = {
  isrc: 0.6,
  artist: 0.15,
  title: 0.15,
  duration: 0.1,
  variantPenalty: 0.25,
};

export interface MatchThresholds {
  /** Bu skorun üstü otomatik çalınır. */
  readonly auto: number;
  /** Bu skorun altı kullanıcıya sorulur. */
  readonly ask: number;
}

export const DEFAULT_THRESHOLDS: MatchThresholds = { auto: 0.85, ask: 0.6 };

export type MatchVerdict = 'auto' | 'uncertain' | 'ask';

export interface ScoredCandidate {
  readonly candidate: TrackCandidate;
  readonly score: number;
  /** Skorun nasıl oluştuğu — kullanıcıya "neden bu?" diye gösterilir. */
  readonly reasons: readonly string[];
}

export interface MatchResult {
  readonly verdict: MatchVerdict;
  /** `ask` verdiktinde de doludur; kullanıcıya seçenek olarak sunulur. */
  readonly best: ScoredCandidate | null;
  readonly alternatives: readonly ScoredCandidate[];
}

/** Sorguda geçmiyorsa adayda cezalandırılan varyant işaretleri. */
const VARIANT_MARKERS = [
  'live',
  'remix',
  'cover',
  'karaoke',
  'instrumental',
  'acoustic',
  'sped up',
  'slowed',
  'nightcore',
  'demo',
  'reprise',
] as const;

/**
 * Karşılaştırma için metni normalize eder: küçült, aksanları çöz, parantez
 * içini at, noktalamayı temizle, boşlukları sadeleştir.
 *
 * `toLowerCase()` bilinçli olarak locale'siz çağrılır — Türkçe locale'de
 * "I" → "ı" dönüşümü katalog karşılaştırmasını bozar.
 */
export function normalize(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * "feat."/"ft."/"&"/"," ile birleşmiş sanatçı listesini ayrıştırır.
 *
 * Ayırıcılar sözcük sınırlarıyla çevrilidir: sınırsız bir `ft` kalıbı
 * "Daft Punk"ı "Da" + "Punk" diye böler.
 */
export function splitArtists(artists: readonly string[]): string[] {
  const out: string[] = [];
  for (const artist of artists) {
    for (const part of artist.split(/\s*(?:\bfeat\b\.?|\bft\b\.?|\bwith\b|\bvs\b\.?|&|,|\bx\b)\s*/i)) {
      const n = normalize(part);
      if (n !== '') out.push(n);
    }
  }
  return out;
}

/** Levenshtein mesafesi — iki satırlık gezinen tampon ile O(min(n,m)) bellek. */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  let curr = new Array<number>(b.length + 1);

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1]! + 1, prev[j]! + 1, prev[j - 1]! + cost);
    }
    const swap = prev;
    prev = curr;
    curr = swap;
  }
  return prev[b.length]!;
}

/** 0..1 arası benzerlik oranı. */
export function similarity(a: string, b: string): number {
  const longest = Math.max(a.length, b.length);
  if (longest === 0) return 1;
  return 1 - levenshtein(a, b) / longest;
}

/**
 * Süre yakınlığı: 3 saniyeye kadar tam puan, 10 saniyeye kadar doğrusal
 * azalır, üstü sıfır. Remaster'lar tipik olarak 1-2 saniye oynar; 10 saniyeden
 * fazla fark neredeyse her zaman farklı bir kayıttır.
 */
export function durationScore(queryMs: number, candidateMs: number): number {
  const delta = Math.abs(queryMs - candidateMs);
  if (delta <= 3000) return 1;
  if (delta >= 10000) return 0;
  return 1 - (delta - 3000) / 7000;
}

/** Sorgudaki sanatçıların adayda ne kadarının karşılandığı. */
export function artistScore(
  query: readonly string[],
  candidate: readonly string[],
): number {
  const q = splitArtists(query);
  const c = splitArtists(candidate);
  if (q.length === 0 || c.length === 0) return 0;

  let matched = 0;
  for (const name of q) {
    if (c.some((other) => other === name || similarity(name, other) >= 0.9)) {
      matched++;
    }
  }
  return matched / q.length;
}

/** Sorguda geçmediği halde adayda geçen varyant işaretleri. */
export function variantMismatches(
  query: TrackQuery,
  candidate: TrackCandidate,
): readonly string[] {
  const q = `${query.title} ${query.album ?? ''}`.toLowerCase();
  const c = `${candidate.title} ${candidate.album ?? ''}`.toLowerCase();
  return VARIANT_MARKERS.filter((m) => c.includes(m) && !q.includes(m));
}

/**
 * Tek bir adayı skorlar.
 *
 * Ağırlıklar **mevcut sinyaller üzerinden yeniden normalize edilir**: ISRC
 * taraflardan birinde yoksa payı diğer sinyallere dağıtılır. Aksi halde ISRC
 * vermeyen katalogların hiçbir adayı eşiği geçemezdi.
 *
 * ISRC iki tarafta da varsa ve tutmuyorsa sinyal 0 alır ama ağırlığını korur —
 * yani toplamı aşağı çeker. Bu bilinçlidir: farklı ISRC genelde farklı kayıttır,
 * ama aynı şarkının başka bir yayını da olabileceği için sert ret uygulanmaz.
 */
export function scoreCandidate(
  query: TrackQuery,
  candidate: TrackCandidate,
  weights: MatchWeights = DEFAULT_WEIGHTS,
): ScoredCandidate {
  const reasons: string[] = [];
  const signals: { weight: number; score: number }[] = [];

  const bothHaveIsrc =
    query.isrc !== undefined && query.isrc !== '' &&
    candidate.isrc !== undefined && candidate.isrc !== '';

  if (bothHaveIsrc) {
    const equal = query.isrc!.toUpperCase() === candidate.isrc!.toUpperCase();
    signals.push({ weight: weights.isrc, score: equal ? 1 : 0 });
    reasons.push(equal ? 'ISRC birebir eşleşti' : 'ISRC tutmuyor');
  } else {
    reasons.push('ISRC yok — başlık, sanatçı ve süreye göre karar verildi');
  }

  const artist = artistScore(query.artists, candidate.artists);
  signals.push({ weight: weights.artist, score: artist });
  if (artist < 1) reasons.push(`sanatçı eşleşmesi %${Math.round(artist * 100)}`);

  const title = similarity(normalize(query.title), normalize(candidate.title));
  signals.push({ weight: weights.title, score: title });
  if (title < 0.95) reasons.push(`başlık benzerliği %${Math.round(title * 100)}`);

  if (query.durationMs !== undefined && candidate.durationMs > 0) {
    const dur = durationScore(query.durationMs, candidate.durationMs);
    signals.push({ weight: weights.duration, score: dur });
    if (dur < 1) {
      const deltaSec = Math.abs(query.durationMs - candidate.durationMs) / 1000;
      reasons.push(`süre ${deltaSec.toFixed(1)} sn farklı`);
    }
  }

  const totalWeight = signals.reduce((sum, s) => sum + s.weight, 0);
  const weighted = signals.reduce((sum, s) => sum + s.weight * s.score, 0);
  let score = totalWeight === 0 ? 0 : weighted / totalWeight;

  const variants = variantMismatches(query, candidate);
  if (variants.length > 0) {
    score -= weights.variantPenalty * variants.length;
    reasons.push(`istenmeyen varyant: ${variants.join(', ')}`);
  }

  return {
    candidate,
    score: Math.max(0, Math.min(1, score)),
    reasons,
  };
}

/**
 * Adaylar arasından en iyisini seçer ve ne yapılacağına karar verir.
 *
 *   score >= 0.85  → otomatik çal
 *   0.60 – 0.85    → çal ama kartta "belirsiz eşleşme" rozeti göster
 *   score <  0.60  → çalma, en iyi 3 adayı kullanıcıya sor
 */
export function pickBest(
  query: TrackQuery,
  candidates: readonly TrackCandidate[],
  weights: MatchWeights = DEFAULT_WEIGHTS,
  thresholds: MatchThresholds = DEFAULT_THRESHOLDS,
): MatchResult {
  if (candidates.length === 0) {
    return { verdict: 'ask', best: null, alternatives: [] };
  }

  const scored = candidates
    .map((c) => scoreCandidate(query, c, weights))
    .sort((a, b) => b.score - a.score);

  const best = scored[0]!;
  const verdict: MatchVerdict =
    best.score >= thresholds.auto
      ? 'auto'
      : best.score >= thresholds.ask
        ? 'uncertain'
        : 'ask';

  return { verdict, best, alternatives: scored.slice(0, 3) };
}
