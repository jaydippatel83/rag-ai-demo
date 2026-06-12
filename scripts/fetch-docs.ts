import "dotenv/config";
import fs from "fs/promises";
import path from "path";

const SOURCES = [
  {
    url: "https://ai-sdk.dev/llms.txt",
    title: "Vercel AI SDK Documentation",
    filename: "ai-sdk-docs.md",
  },
];

async function fetchAndSave() {
  const dataDir = path.join(process.cwd(), "data");
  await fs.mkdir(dataDir, { recursive: true });

  for (const source of SOURCES) {
    console.log(`Fetching ${source.url}...`);
    const response = await fetch(source.url);
    if (!response.ok) {
      throw new Error(`Failed to fetch ${source.url}: ${response.status}`);
    }

    const text = await response.text();
    const filepath = path.join(dataDir, source.filename);
    await fs.writeFile(filepath, text, "utf-8");

    console.log(`  Saved ${text.length} chars to ${source.filename}`);
  }

  console.log("\nDone fetching all sources.");
}

fetchAndSave().catch((err) => {
  console.error(err);
  process.exit(1);
});