import "dotenv/config";
import { generateEmbedding } from "../lib/embeddings";
import { supabaseAdmin } from "../lib/supabase";

const TEST_QUERIES = [
  "How do I stream text responses with the AI SDK?",
  "What is generateObject and how do I use Zod schemas?",
  "How does tool calling work with multiple steps?",
  "What providers does the AI SDK support?",
  "How do I handle errors when the model fails?",
];

async function testSearch(query: string) {
  console.log(`\n🔍 Query: "${query}"`);
  console.log("─".repeat(80));

  const embedding = await generateEmbedding(query);

  const { data, error } = await supabaseAdmin.rpc("hybrid_search", {
    query_text: query,
    query_embedding: JSON.stringify(embedding) as any,
    match_count: 5,
    full_text_weight: 1.0,
    semantic_weight: 1.0,
    rrf_k: 50,
  });

  if (error) {
    console.error("Error:", error);
    return;
  }

  if (!data || data.length === 0) {
    console.log("   No results.");
    return;
  }

  data.forEach((row: any, i: number) => {
    const preview = row.content.replace(/\s+/g, " ").slice(0, 150);
    console.log(
      `   ${i + 1}. [rrf=${row.rrf_score.toFixed(4)} | sem=${row.similarity.toFixed(3)} | fts=${row.fts_rank.toFixed(3)}]`
    );
    console.log(`      chunk #${row.chunk_index}: ${preview}...`);
  });
}

async function main() {
  for (const query of TEST_QUERIES) {
    await testSearch(query);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});