import { FileText } from 'lucide-react';
import { PhasePlaceholder } from '../../components/PhasePlaceholder';

export function PdfCenterView() {
  return (
    <PhasePlaceholder
      icon={FileText}
      title="PDF Center — Gelişmiş PDF Merkezi"
      phase="PHASE 4"
      description="PDF.js tabanlı okuma, işaretleme ve akıllı çeviri entegrasyonu bu modülde yer alacaktır. Orijinal PDF verisi korunarak çizimler ayrı bir annotation katmanında tutulacaktır."
      plannedItems={[
        'PDF içe aktarma, sayfa küçük resimleri, döndürme ve yakınlaştırma',
        'Mevcut Stylus Engine ile doğrudan PDF üzerine yazma ve fosforlu işaretleme',
        'Metin arama ve sayfa bazlı OCR altyapısı (Phase 5)',
        'Annotation katmanı ile güvenli PDF dışa aktarma',
      ]}
    />
  );
}
