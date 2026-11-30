import { PDFParse, PasswordException } from "pdf-parse";

export type PdfExtractResult = {
  text: string;
  pageCount: number;
};

const PAGE_MARKER_PREFIX = "--- Page ";

/** Extract plain text from PDF bytes with per-page markers for ingest metadata. */
export async function extractPdfText(buffer: Buffer): Promise<PdfExtractResult> {
  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getText();
    const pages = result.pages ?? [];
    const parts: string[] = [];
    for (const page of pages) {
      const body = page.text.replace(/\s+/g, " ").trim();
      if (!body) continue;
      parts.push(`${PAGE_MARKER_PREFIX}${page.num} ---\n\n${body}`);
    }
    const text = parts.join("\n\n").trim();
    return { text, pageCount: result.total ?? pages.length };
  } catch (err) {
    if (err instanceof PasswordException) {
      throw new Error("Password-protected PDFs are not supported");
    }
    throw err;
  } finally {
    await parser.destroy();
  }
}

export function pageNumberFromChunkText(chunk: string): number | undefined {
  const marker = chunk.match(/--- Page (\d+) ---/);
  if (marker) return Number.parseInt(marker[1]!, 10);
  return undefined;
}