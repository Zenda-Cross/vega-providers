import { Post } from "../../providers/types";
import { ResolvedMediaMeta, ScoredPost } from "./types";

const NOISE_WORDS = /\b(?:hindi|english|tamil|telugu|malayalam|kannada|bengali|punjabi|marathi|dual[\s.-]*audio|multi[\s.-]*audio|dubbed|subbed|sub|dub|web[\s.-]*dl|webrip|bluray|brrip|hdrip|hdtv|remux|hevc|avc|x264|x265|10bit|hdr|hdr10|dv|dolby|atmos|aac|dts|ddp?\d(?:\.\d)?|2160p|1080p|720p|480p|360p|4k|uhd|fhd|full\s*movie|download|esub|msub|esubs|uncut|unrated|extended|directors?\s*cut)\b/gi;

export function normalizeTitle(input: string): string {
  return String(input || "")
    .toLowerCase()
    .replace(/\[[^\]]*\]|\([^)]*\)/g, " ")
    .replace(NOISE_WORDS, " ")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractYear(text: string): number | undefined {
  const matches = String(text || "").match(/\b(18\d{2}|19\d{2}|20\d{2})\b/g);
  if (!matches || matches.length === 0) return undefined;
  return Number(matches[0]);
}

function tokenOverlap(a: string, b: string): number {
  const aTokens = a.split(" ").filter(Boolean);
  const bTokens = b.split(" ").filter(Boolean);
  if (aTokens.length === 0 || bTokens.length === 0) return 0;
  const bSet = new Set(bTokens);
  let hits = 0;
  for (const t of aTokens) {
    if (bSet.has(t)) hits++;
  }
  const union = new Set([...aTokens, ...bTokens]).size;
  return union === 0 ? 0 : hits / union;
}

function looksLikeSeries(text: string): boolean {
  return /\b(?:season|s\d{1,2}|episode|ep\.?\s*\d+|complete\s+series|web[\s.-]*series)\b/i.test(text);
}

export function scorePost(post: Post, media: ResolvedMediaMeta): ScoredPost {
  let score = 0;
  const reasons: string[] = [];

  if (media.imdbId && post.ids?.imdb?.toLowerCase() === media.imdbId.toLowerCase()) {
    score += 200;
    reasons.push("imdb-id");
  }
  if (media.tmdbId && post.ids?.tmdb && String(post.ids.tmdb) === String(media.tmdbId)) {
    score += 200;
    reasons.push("tmdb-id");
  }
  if (media.imdbId && post.link.toLowerCase().includes(media.imdbId.toLowerCase())) {
    score += 180;
    reasons.push("imdb-in-link");
  }

  const candidateNorm = normalizeTitle(post.title);
  const targetNorms = media.altTitles.map(normalizeTitle).filter(Boolean);
  let bestTitleScore = 0;

  for (const targetNorm of targetNorms) {
    if (!targetNorm || !candidateNorm) continue;
    if (candidateNorm === targetNorm) {
      bestTitleScore = Math.max(bestTitleScore, 100);
    } else if (candidateNorm.startsWith(`${targetNorm} `)) {
      bestTitleScore = Math.max(bestTitleScore, 80);
    } else {
      const overlap = tokenOverlap(candidateNorm, targetNorm);
      if (overlap >= 0.75) {
        bestTitleScore = Math.max(bestTitleScore, Math.round(overlap * 75));
      } else if (overlap >= 0.5) {
        bestTitleScore = Math.max(bestTitleScore, Math.round(overlap * 45));
      }
    }
  }

  score += bestTitleScore;
  if (bestTitleScore > 0) reasons.push(`title:${bestTitleScore}`);

  const candidateYear = post.year ?? extractYear(post.title);
  if (media.year && candidateYear) {
    if (candidateYear === media.year) {
      score += 35;
      reasons.push("year-exact");
    } else if (Math.abs(candidateYear - media.year) === 1) {
      score += 10;
      reasons.push("year-near");
    } else {
      score -= 45;
      reasons.push("year-mismatch");
    }
  }

  const postIsSeries = post.type ? post.type === "series" : looksLikeSeries(post.title);
  if (media.mediaType === "tv" && postIsSeries) {
    score += 20;
    reasons.push("type-tv");
  } else if (media.mediaType === "movie" && !postIsSeries) {
    score += 10;
    reasons.push("type-movie");
  } else if (media.mediaType === "movie" && postIsSeries) {
    score -= 35;
    reasons.push("type-mismatch");
  }

  return { post, score, reasons };
}

export function matchPosts(
  posts: Post[],
  media: ResolvedMediaMeta,
  maxMatches = 3,
): ScoredPost[] {
  const seen = new Set<string>();
  const scored: ScoredPost[] = [];

  for (const post of posts) {
    if (!post?.link || seen.has(post.link)) continue;
    seen.add(post.link);
    const result = scorePost(post, media);
    if (result.score >= 60) {
      scored.push(result);
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, maxMatches);
}
