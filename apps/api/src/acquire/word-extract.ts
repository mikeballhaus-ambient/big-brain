import mammoth from "mammoth";
import WordExtractor from "word-extractor";

export type WordExtractResult = {
  text: string;
};

function assertExtractedText(text: string, kind: string): void {
  if (!text.trim()) {
    throw new Error(`No extractable text in ${kind} (empty or unsupported content)`);
  }
}

/** Office Open XML Word (.docx). */
export async function extractDocxText(buffer: Buffer): Promise<WordExtractResult> {
  const result = await mammoth.extractRawText({ buffer });
  const text = result.value.replace(/\r\n/g, "\n").trim();
  if (result.messages.length > 0) {
    const warnings = result.messages.filter((m) => m.type === "warning");
    if (warnings.length > 0 && !text) {
      throw new Error("DOCX could not be converted to text");
    }
  }
  assertExtractedText(text, "DOCX");
  return { text };
}

/** Legacy Word 97–2003 binary (.doc). */
export async function extractDocText(buffer: Buffer): Promise<WordExtractResult> {
  const extractor = new WordExtractor();
  const doc = await extractor.extract(buffer);
  const text = [doc.getBody(), doc.getFootnotes(), doc.getEndnotes()]
    .map((s) => s?.trim() ?? "")
    .filter(Boolean)
    .join("\n\n")
    .trim();
  assertExtractedText(text, "DOC");
  return { text };
}

export async function extractWordText(
  buffer: Buffer,
  ext: ".doc" | ".docx",
): Promise<WordExtractResult> {
  if (ext === ".docx") return extractDocxText(buffer);
  return extractDocText(buffer);
}