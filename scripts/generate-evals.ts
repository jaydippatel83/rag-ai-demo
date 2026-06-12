import "dotenv/config";
import fs from "fs/promises";
import path from "path";
import Anthropic from "@anthropic-ai/sdk";
import { supabaseAdmin } from "../lib/supabase";

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

interface EvalPair {
  question: string;
  expected_chunk_id: number;
  chunk_content: string;
  source_url: string;
  chunk_index: number;
}

const GENERATION_PROMPT = `You are creating evaluation data for a retrieval system.

Given the chunk of documentation below, generate exactly ONE question that:
1. A real developer might actually ask
2. Is specifically answered by THIS chunk (not generic)
3. Uses natural phrasing (not just keywords from the chunk)
4. Does NOT include phrases like "according to the docs" or "in this chunk"

Return ONLY the question, no preamble, no quotes, no explanation.

<chunk>
{{CHUNK}}
</chunk>`;

async function generateQuestionForChunk(chunkContent: string): Promise<string> {
  const response = await anthropic.messages.create({
    model: "claude-haiku-4-5",
    max_tokens: 150,
    messages: [
      {
        role: "user",
        content: GENERATION_PROMPT.replace("{{CHUNK}}", chunkContent),
      },
    ],
  });

  const textBlock = response.content.find((b) => b.type === "text");
  if (!textBlock || textBlock.type !== "text") {
    throw new Error("No text response");
  }

  return textBlock.text.trim();
}

async function main() {
  // Sample N chunks for evals — 100 is a good starting point
  const SAMPLE_SIZE = 100;

  console.log(`📊 Generating ${SAMPLE_SIZE} synthetic eval pairs...`);

  // Pull a random sample of chunks
  const { data: chunks, error } = await supabaseAdmin
    .from("documents")
    .select("id, content, source_url, chunk_index")
    .limit(SAMPLE_SIZE);

  if (error) throw error;
  if (!chunks || chunks.length === 0) {
    throw new Error("No chunks found — did you run ingestion?");
  }

  console.log(`   Found ${chunks.length} chunks to generate questions for`);

  const evalPairs: EvalPair[] = [];
  let failed = 0;

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    process.stdout.write(`   Generating ${i + 1}/${chunks.length}\r`);

    try {
      const question = await generateQuestionForChunk(chunk.content);

      // Sanity check: question shouldn't be trivially short
      if (question.length < 10) {
        failed++;
        continue;
      }

      evalPairs.push({
        question,
        expected_chunk_id: chunk.id,
        chunk_content: chunk.content,
        source_url: chunk.source_url,
        chunk_index: chunk.chunk_index,
      });
    } catch (err) {
      failed++;
      console.error(`\n   Failed on chunk ${chunk.id}:`, err);
    }
  }

  console.log(`\n   ✓ Generated ${evalPairs.length} pairs (${failed} failures)`);

  // Save to disk
  const outputPath = path.join(process.cwd(), "data", "eval-dataset.json");
  await fs.writeFile(outputPath, JSON.stringify(evalPairs, null, 2));
  console.log(`   Saved to ${outputPath}`);

  // Print a few examples so you can sanity-check
  console.log("\n📝 Sample eval pairs:");
  evalPairs.slice(0, 5).forEach((pair, i) => {
    console.log(`\n   ${i + 1}. Question: ${pair.question}`);
    console.log(`      Expected chunk: #${pair.chunk_index}`);
    console.log(`      Chunk preview: ${pair.chunk_content.slice(0, 100)}...`);
  });
}

main().catch((err) => {
  console.error("\n❌", err);
  process.exit(1);
});