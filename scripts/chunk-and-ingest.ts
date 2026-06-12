import "dotenv/config";
import fs from "fs/promises";
import path from "path";
import { chunkText } from "../lib/chunker";
import { generateChunkContext } from "../lib/context-generator";
import { generateEmbeddings } from "../lib/embeddings";
import { supabaseAdmin } from "../lib/supabase";

interface DocSource {
  filename: string;
  url: string;
  title: string;
}

const SOURCES: DocSource[] = [
  {
    filename: "ai-sdk-docs.md",
    url: "https://ai-sdk.dev/llms.txt",
    title: "Vercel AI SDK Documentation",
  },
];

async function ingestDocument(source: DocSource) {
  console.log(`\n📄 Processing ${source.title}`);

  // 1. Read the file
  const filepath = path.join(process.cwd(), "data", source.filename);
  const wholeDocument = await fs.readFile(filepath, "utf-8");
  console.log(`   Document size: ${wholeDocument.length} chars`);

  // 2. Chunk it
  const chunks = chunkText(wholeDocument, { chunkSize: 800, overlap: 100 });
  console.log(`   Created ${chunks.length} chunks`);

  // 3. Generate context for each chunk (sequentially to benefit from prompt caching)
  console.log(`   Generating context for chunks...`);
  const contextualizedChunks: Array<{
    content: string;
    contentWithContext: string;
    chunkIndex: number;
  }> = [];

  for (const chunk of chunks) {
    process.stdout.write(`     Chunk ${chunk.chunkIndex + 1}/${chunks.length}\r`);

    const context = await generateChunkContext(wholeDocument, chunk.content);
    const contentWithContext = `${context}\n\n${chunk.content}`;

    contextualizedChunks.push({
      content: chunk.content,
      contentWithContext,
      chunkIndex: chunk.chunkIndex,
    });
  }
  console.log(`\n   ✓ Generated ${contextualizedChunks.length} contexts`);

  // 4. Generate embeddings in batches
  console.log(`   Generating embeddings...`);
  const BATCH_SIZE = 100;
  const embeddings: number[][] = [];

  for (let i = 0; i < contextualizedChunks.length; i += BATCH_SIZE) {
    const batch = contextualizedChunks.slice(i, i + BATCH_SIZE);
    const texts = batch.map((c) => c.contentWithContext);
    const batchEmbeddings = await generateEmbeddings(texts);
    embeddings.push(...batchEmbeddings);
    console.log(`     Embedded ${Math.min(i + BATCH_SIZE, contextualizedChunks.length)}/${contextualizedChunks.length}`);
  }

  // 5. Insert into Supabase
  console.log(`   Inserting into database...`);
  const rows = contextualizedChunks.map((chunk, i) => ({
    source_url: source.url,
    source_title: source.title,
    chunk_index: chunk.chunkIndex,
    content: chunk.content,
    content_with_context: chunk.contentWithContext,
    embedding: embeddings[i],
    metadata: { token_count_approx: 800 },
  }));

  // Insert in batches to avoid request size limits
  const INSERT_BATCH = 50;
  for (let i = 0; i < rows.length; i += INSERT_BATCH) {
    const batch = rows.slice(i, i + INSERT_BATCH);
    const { error } = await supabaseAdmin.from("documents").insert(batch);
    if (error) {
      console.error("Insert error:", error);
      throw error;
    }
  }

  console.log(`   ✓ Inserted ${rows.length} rows`);
}

async function main() {
  // Optional: clear existing data first
  const shouldClear = process.argv.includes("--clear");
  if (shouldClear) {
    console.log("🗑️  Clearing existing documents...");
    const { error } = await supabaseAdmin
      .from("documents")
      .delete()
      .neq("id", 0);
    if (error) throw error;
  }

  for (const source of SOURCES) {
    await ingestDocument(source);
  }

  console.log("\n✅ Ingestion complete.");
}

main().catch((err) => {
  console.error("\n❌ Error:", err);
  process.exit(1);
});