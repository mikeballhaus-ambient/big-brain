import { extractPdfText } from "./pdf-extract.js";
import { extractWordText } from "./word-extract.js";

export const ALLOWED_FILE_EXT = new Set([
  ".txt",
  ".md",
  ".pdf",
  ".doc",
  ".docx",
]);

export function fileExtensionFromFilename(filename: string): string {
  if (!filename.includes(".")) return ".txt";
  return `.${filename.split(".").pop()!.toLowerCase()}`;
}

export function fileMime(filename: string, ext: string): string {
  const lower = filename.toLowerCase();
  if (ext === ".pdf") return "application/pdf";
  if (ext === ".docx") {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  if (ext === ".doc") return "application/msword";
  if (lower.endsWith(".md")) return "text/markdown";
  return "text/plain";
}

export type FileExtractResult = {
  text: string;
  pageCount?: number;
  charCount: number;
};

export async function textFromUpload(
  buffer: Buffer,
  ext: string,
): Promise<FileExtractResult> {
  if (ext === ".pdf") {
    const { text, pageCount } = await extractPdfText(buffer);
    if (!text.trim()) {
      throw new Error(
        "No extractable text in PDF (scanned or empty pages). OCR is not supported in v1.",
      );
    }
    return { text, pageCount, charCount: text.length };
  }
  if (ext === ".doc" || ext === ".docx") {
    const { text } = await extractWordText(buffer, ext);
    return { text, charCount: text.length };
  }
  const text = buffer.toString("utf8");
  if (!text.trim()) {
    throw new Error("File is empty");
  }
  return { text, charCount: text.length };
}
