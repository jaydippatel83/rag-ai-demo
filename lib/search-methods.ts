import { supabaseAdmin } from "./supabase";
import { generateEmbedding } from "./embeddings";

export interface RetrievedChunk {
  id: number;
  chunk_index: number;
  score: number;
}

// Method 1: Vector-only search
export async function vectorSearch(
  query: string,
  matchCount: number
): Promise<RetrievedChunk[]> {
  const embedding = await generateEmbedding(query);

  const { data, error } = await supabaseAdmin.rpc("vector_search", {
    query_embedding: JSON.stringify(embedding) as any,
    match_count: matchCount,
  });

  if (error) throw error;
  return (data as any[]) ?? [];
}

// Method 2: Keyword-only search
export async function keywordSearch(
  query: string,
  matchCount: number
): Promise<RetrievedChunk[]> {
  const { data, error } = await supabaseAdmin.rpc("keyword_search", {
    query_text: query,
    match_count: matchCount,
  });

  if (error) throw error;
  return (data as any[]) ?? [];
}

// Method 3: Hybrid (we already built this)
export async function hybridSearchForEval(
  query: string,
  matchCount: number
): Promise<RetrievedChunk[]> {
  const embedding = await generateEmbedding(query);

  const { data, error } = await supabaseAdmin.rpc("hybrid_search", {
    query_text: query,
    query_embedding: JSON.stringify(embedding) as any,
    match_count: matchCount,
    full_text_weight: 1.0,
    semantic_weight: 1.0,
    rrf_k: 50,
  });

  if (error) throw error;
  return ((data as any[]) ?? []).map((row) => ({
    id: row.id,
    chunk_index: row.chunk_index,
    score: row.rrf_score,
  }));
}