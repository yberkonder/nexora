export type BatchOperation =
  | 'merge'
  | 'split'
  | 'rotate'
  | 'delete-pages'
  | 'reverse-pages'
  | 'compress'
  | 'pdf-to-images'
  | 'images-to-pdf'
  | 'watermark'
  | 'page-numbers'
  | 'header-footer'
  | 'metadata'
  | 'ocr'
  | 'rename';

export type BatchItemStatus = 'pending' | 'processing' | 'done' | 'failed';

export interface BatchFileItem {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  pageCount?: number;
  source: 'local' | 'library' | 'google-drive';
  bytes?: ArrayBuffer;
  driveFileId?: string;
  status: BatchItemStatus;
  progress: number;
  error?: string;
  resultName?: string;
  resultBytes?: Uint8Array;
  resultMimeType?: string;
}

export interface BatchOptions {
  renamePattern: string;
  rotateDegrees: 90 | 180 | 270;
  pagesSpec: string;
  watermarkText: string;
  headerText: string;
  footerText: string;
  metaTitle: string;
  metaAuthor: string;
  metaSubject: string;
  saveToLibrary: boolean;
}

export const BATCH_OPERATION_META: Array<{ id: BatchOperation; group: string; label: string }> = [
  { id: 'merge', group: 'PDF İşlemleri', label: 'Tek PDF olarak Birleştir' },
  { id: 'split', group: 'PDF İşlemleri', label: 'Ayrı Sayfalara / Aralığa Böl' },
  { id: 'rotate', group: 'PDF İşlemleri', label: 'Sayfaları Döndür' },
  { id: 'delete-pages', group: 'PDF İşlemleri', label: 'Sayfa Sil' },
  { id: 'reverse-pages', group: 'PDF İşlemleri', label: 'Sayfa Sırasını Ters Çevir' },
  { id: 'compress', group: 'PDF İşlemleri', label: 'PDF Sıkıştır' },
  { id: 'pdf-to-images', group: 'PDF İşlemleri', label: 'PDF → Görseller (ZIP)' },
  { id: 'images-to-pdf', group: 'PDF İşlemleri', label: 'Görseller → Tek PDF' },
  { id: 'watermark', group: 'Düzenleme', label: 'Filigran Ekle' },
  { id: 'page-numbers', group: 'Düzenleme', label: 'Sayfa Numarası Ekle' },
  { id: 'header-footer', group: 'Düzenleme', label: 'Üstbilgi / Altbilgi Ekle' },
  { id: 'metadata', group: 'Düzenleme', label: 'Metadata Düzenle' },
  { id: 'ocr', group: 'Düzenleme', label: 'Toplu OCR (Arama İndeksine Ekle)' },
  { id: 'rename', group: 'Dosya İşlemleri', label: 'Toplu Dosya Adlandır' },
];
