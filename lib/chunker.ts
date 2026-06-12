import { encoding_for_model } from "tiktoken";

// We use the tokenizer that matches text-embedding-3-small
const encoder = encoding_for_model("text-embedding-3-small");

export interface Chunk {
  content: string;
  chunkIndex: number;
  tokenCount: number;
}

export function chunkText(
  text: string,
  options: { chunkSize?: number; overlap?: number } = {}
): Chunk[] {
  const chunkSize = options.chunkSize ?? 800;
  const overlap = options.overlap ?? 100;

  const tokens = encoder.encode(text);
  const chunks: Chunk[] = [];
  let chunkIndex = 0;

  for (let start = 0; start < tokens.length; start += chunkSize - overlap) {
    const end = Math.min(start + chunkSize, tokens.length);
    const chunkTokens = tokens.slice(start, end);
    const content = new TextDecoder().decode(encoder.decode(chunkTokens));

    chunks.push({
      content,
      chunkIndex,
      tokenCount: chunkTokens.length,
    });

    chunkIndex++;
    if (end === tokens.length) break;
  }

  return chunks;
}