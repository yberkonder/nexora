import { FolderKanban } from 'lucide-react';
import { PhasePlaceholder } from '../../components/PhasePlaceholder';

export function LibraryView() {
  return (
    <PhasePlaceholder
      icon={FolderKanban}
      title="Library — Defter & Dosya Merkezi"
      phase="PHASE 3"
      description="Bu modül, Phase 2 Apple Pencil prototipi iPad Air 4 üzerinde doğrulandıktan sonra geliştirilecektir. Tüm defterler ve klasörler IndexedDB üzerinde çevrimdışı saklanacaktır."
      plannedItems={[
        'Defter oluşturma, yeniden adlandırma, çoğaltma ve silme',
        'Klasör ve alt klasör hiyerarşisi',
        'Kapak/renk seçimi ve favoriler',
        'Arama ve filtreleme',
      ]}
    />
  );
}
