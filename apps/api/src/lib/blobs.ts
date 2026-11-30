import fs from "node:fs";
import path from "node:path";

export function blobsDir(dataDir: string): string {
  const dir = path.join(dataDir, "blobs");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function writeExtractArtifact(
  dataDir: string,
  sourceId: string,
  text: string,
): string {
  const key = `sources/${sourceId}/extract.txt`;
  const full = path.join(blobsDir(dataDir), key);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, text, "utf8");
  return key;
}

export function readExtractArtifact(
  dataDir: string,
  storageKey: string,
): string | undefined {
  const full = path.join(blobsDir(dataDir), storageKey);
  if (!fs.existsSync(full)) return undefined;
  return fs.readFileSync(full, "utf8");
}

export function deleteExtractArtifact(dataDir: string, storageKey: string): void {
  const full = path.join(blobsDir(dataDir), storageKey);
  if (fs.existsSync(full)) fs.unlinkSync(full);
}

export function deleteSourceBlobDir(dataDir: string, sourceId: string): void {
  const dir = path.join(blobsDir(dataDir), `sources/${sourceId}`);
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
}

export function writePdfArtifact(
  dataDir: string,
  sourceId: string,
  buffer: Buffer,
): string {
  const key = `sources/${sourceId}/source.pdf`;
  const full = path.join(blobsDir(dataDir), key);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, buffer);
  return key;
}

/** Store original uploaded office file for re-extract (`.doc` / `.docx`). */
export function writeWordArtifact(
  dataDir: string,
  sourceId: string,
  buffer: Buffer,
  ext: ".doc" | ".docx",
): string {
  const key = `sources/${sourceId}/source${ext}`;
  const full = path.join(blobsDir(dataDir), key);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, buffer);
  return key;
}

export function writeSqliteDatabase(
  dataDir: string,
  sourceId: string,
  buffer: Buffer,
  ext: string,
): string {
  const safeExt = ext === ".db" || ext === ".sqlite" ? ext : ".sqlite";
  const key = `sources/${sourceId}/database${safeExt}`;
  const full = path.join(blobsDir(dataDir), key);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, buffer);
  return key;
}

export function sqliteDatabaseAbsolutePath(dataDir: string, storageKey: string): string {
  return path.join(blobsDir(dataDir), storageKey);
}