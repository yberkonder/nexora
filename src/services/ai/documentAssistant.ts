import { extractPageTextSpans, loadPdfDocument } from '../../features/pdf-center/pdfLoader';
import { listNotebookPages, loadPageElements } from '../storage/notebookRepository';
import type { PdfRecord } from '../../types/pdf';

export type DocumentAiAction =
  | 'doc-summary'
  | 'compare-pdfs'
  | 'common-points'
  | 'find-contradictions'
  | 'explain-technical'
  | 'doc-questions';

export const DOCUMENT_AI_ACTIONS: Array<{ id: DocumentAiAction; label: string; description: string }> = [
  { id: 'doc-summary', label: 'Belge Özeti', description: 'Kaynak ve sayfa numaralı özet' },
  { id: 'compare-pdfs', label: 'Belgeleri Karşılaştır', description: 'Farklar, ortak yönler ve tablolar' },
  { id: 'common-points', label: 'Ortak Noktalar', description: 'Birden fazla belgedeki örtüşmeler' },
  { id: 'find-contradictions', label: 'Eksik / Çelişki Bul', description: 'Tutarsızlık ve boşluk tespiti' },
  { id: 'explain-technical', label: 'Teknik Açıklama', description: 'Kavram ve parametre analizi' },
  { id: 'doc-questions', label: 'Soru Üret', description: 'Belgeden çalışma soruları' },
];

export interface DocumentContextChunk {
  docId: string;
  docTitle: string;
  docType: 'pdf' | 'notebook';
  pageNumber: number;
  text: string;
}

export async function extractNotebookChunks(
  notebookId: string,
  notebookTitle: string
): Promise<DocumentContextChunk[]> {
  const pages = await listNotebookPages(notebookId);
  const chunks: DocumentContextChunk[] = [];

  for (let i = 0; i < pages.length; i += 1) {
    const page = pages[i];
    const elements = await loadPageElements(page.id);
    const parts: string[] = [];
    for (const el of elements) {
      if (el.type === 'text' && el.content.trim()) parts.push(el.content.trim());
      else if (el.type === 'formula') {
        parts.push(`Formül: ${el.expression} ${el.unit ?? ''} (${el.note})`);
      } else if (el.type === 'table') {
        parts.push(el.rows.map((r) => r.join(' | ')).join('\n'));
      }
    }
    if (parts.length > 0) {
      chunks.push({
        docId: notebookId,
        docTitle: notebookTitle,
        docType: 'notebook',
        pageNumber: i + 1,
        text: parts.join('\n'),
      });
    }
  }
  return chunks;
}

export async function extractPdfChunks(
  record: PdfRecord,
  pdfBytes: ArrayBuffer,
  maxPages = 20
): Promise<DocumentContextChunk[]> {
  const doc = await loadPdfDocument(pdfBytes);
  const limit = Math.min(doc.numPages, maxPages);
  const chunks: DocumentContextChunk[] = [];

  for (let p = 1; p <= limit; p += 1) {
    const { fullText } = await extractPageTextSpans(doc, p, 1, 0);
    if (fullText.trim()) {
      chunks.push({
        docId: record.id,
        docTitle: record.title,
        docType: 'pdf',
        pageNumber: p,
        text: fullText.trim().slice(0, 1800),
      });
    }
  }
  return chunks;
}

/**
 * Builds a strict citation-grounded prompt requiring [Kaynak: <Belge>, s.<N>] references.
 */
export function buildGroundedDocumentPrompt(
  action: DocumentAiAction,
  chunks: DocumentContextChunk[],
  userQuestion?: string
): string {
  const actionInstructions: Record<DocumentAiAction, string> = {
    'doc-summary': 'Verilen kaynak belgelerin kapsamlı ama öz bir özetini çıkar.',
    'compare-pdfs': 'Verilen belgeleri benzerlikler, farklılıklar, teknik parametreler ve sonuçlar açısından tablo/maddeler halinde karşılaştır.',
    'common-points': 'Birden fazla belge arasında geçen ortak kavramları, bulguları ve kararları listele.',
    'find-contradictions': 'Belgeler arasında eksik bırakılmış bilgileri, belirsizlikleri veya birbirleriyle çelişen ifadeleri tespit et.',
    'explain-technical': 'Belgelerdeki teknik kavramları, formülleri ve parametreleri anlaşılır mühendislik diliyle açıkla.',
    'doc-questions': 'Verilen kaynak belgelere dayanan 6 adet kontrol sorusu ve kısa cevap anahtarı oluştur.',
  };

  const contextBlock = chunks
    .map((c) => `[Belge: ${c.docTitle} (${c.docType.toUpperCase()}) | Sayfa: ${c.pageNumber}]\n${c.text}`)
    .join('\n\n---\n\n');

  return [
    'ZORUNLU KAYNAK KURALI:',
    '1. Yalnızca aşağıda verilen belge parçalarına dayanarak cevap ver.',
    '2. Her önemli bilginin sonuna [Kaynak: <Belge Adı>, s.<Sayfa>] biçiminde kaynak gösterimi ekle.',
    '3. Kaynaklarda yer almayan hiçbir bilgiyi kesin gerçek gibi sunma; açıkça "Kaynaklarda belirtilmemiştir" yaz.',
    '',
    `Görev: ${actionInstructions[action]}`,
    userQuestion?.trim() ? `Kullanıcı Sorusu: ${userQuestion.trim()}` : '',
    '',
    'KAYNAK BELGELER:',
    contextBlock || '(Metin içeriği bulunamadı)',
  ]
    .filter((line) => line !== '')
    .join('\n');
}
