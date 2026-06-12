import { supabaseAdmin } from "./supabase";
import { generateEmbedding } from "./embeddings";

export interface SearchResult {
  id: number;
  source_url: string;
  source_title: string;
  chunk_index: number;
  content: string;
  content_with_context: string;
  metadata: Record<string, any>;
  similarity: number;
  fts_rank: number;
  rrf_score: number;
}

export interface HybridSearchOptions {
  matchCount?: number;
  fullTextWeight?: number;
  semanticWeight?: number;
  rrfK?: number;
}

export async function hybridSearch(
  query: string,
  options: HybridSearchOptions = {}
): Promise<SearchResult[]> {
  const {
    matchCount = 20,
    fullTextWeight = 1.0,
    semanticWeight = 1.0,
    rrfK = 50,
  } = options;

  const embedding = await generateEmbedding(query);

  const { data, error } = await supabaseAdmin.rpc("hybrid_search", {
    query_text: query,
    query_embedding: JSON.stringify(embedding) as any,
    match_count: matchCount,
    full_text_weight: fullTextWeight,
    semantic_weight: semanticWeight,
    rrf_k: rrfK,
  });

  if (error) {
    throw new Error(`Hybrid search failed: ${error.message}`);
  }

  return (data as SearchResult[]) ?? [];
}