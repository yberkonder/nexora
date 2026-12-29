import type { PdfPageAnnotation, PdfRecord } from '../../types/pdf';
import { getDb } from './db';

export function makeAnnotationId(pdfId: string, pageNumber: number): string {
  return `${pdfId}::p${pageNumber}`;
}

export async function listPdfs(): Promise<PdfRecord[]> {
  const db = await getDb();
  const records = await db.getAll('pdfs');
  return records.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getPdfRecord(id: string): Promise<PdfRecord | undefined> {
  const db = await getDb();
  return db.get('pdfs', id);
}

export async function savePdfRecord(record: PdfRecord): Promise<PdfRecord> {
  const db = await getDb();
  const updated = { ...record, updatedAt: Date.now() };
  await db.put('pdfs', updated);
  return updated;
}

export async function deletePdfRecord(id: string): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['pdfs', 'annotations'], 'readwrite');
  const annotations = await tx.objectStore('annotations').index('byPdfId').getAllKeys(id);
  for (const key of annotations) {
    await tx.objectStore('annotations').delete(key);
  }
  await tx.objectStore('pdfs').delete(id);
  await tx.done;
}

export async function loadPdfPageAnnotation(
  pdfId: string,
  pageNumber: number
): Promise<PdfPageAnnotation> {
  const db = await getDb();
  const id = makeAnnotationId(pdfId, pageNumber);
  const existing = await db.get('annotations', id);
  if (existing) return existing;
  return {
    id,
    pdfId,
    pageNumber,
    strokes: [],
    highlights: [],
    notes: [],
    updatedAt: Date.now(),
  };
}

export async function loadAllPdfAnnotations(pdfId: string): Promise<PdfPageAnnotation[]> {
  const db = await getDb();
  const items = await db.getAllFromIndex('annotations', 'byPdfId', pdfId);
  return items.sort((a, b) => a.pageNumber - b.pageNumber);
}

export async function savePdfPageAnnotation(
  annotation: PdfPageAnnotation
): Promise<PdfPageAnnotation> {
  const db = await getDb();
  const updated: PdfPageAnnotation = {
    ...annotation,
    id: makeAnnotationId(annotation.pdfId, annotation.pageNumber),
    updatedAt: Date.now(),
  };
  await db.put('annotations', updated);
  return updated;
}

export async function importPdfAnnotations(
  pdfId: string,
  annotations: PdfPageAnnotation[]
): Promise<number> {
  const db = await getDb();
  const tx = db.transaction('annotations', 'readwrite');
  let count = 0;
  for (const ann of annotations) {
    if (!ann || typeof ann.pageNumber !== 'number') continue;
    await tx.store.put({
      ...ann,
      id: makeAnnotationId(pdfId, ann.pageNumber),
      pdfId,
      updatedAt: Date.now(),
    });
    count += 1;
  }
  await tx.done;
  return count;
}
