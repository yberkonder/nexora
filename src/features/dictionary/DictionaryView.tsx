import { BookOpen } from 'lucide-react';
import { PhasePlaceholder } from '../../components/PhasePlaceholder';

export function DictionaryView() {
  return (
    <PhasePlaceholder
      icon={BookOpen}
      title="Dictionary — Kişisel Sözlük"
      phase="PHASE 6"
      description="Smart Translate ile çevrilen kelimelerin kaydedildiği, çok dilli öğrenme ve aralıklı tekrar sistemidir."
      plannedItems={[
        'Almanca artikel, çoğul biçimi, kelime türü ve A1–B2 seviye alanları',
        'Örnek cümle, Türkçe çeviri ve telaffuz bilgileri',
        'Kategori, seviye ve kelime türüne göre filtreleme',
        'Günlük tekrar ve çoktan seçmeli test altyapısı',
      ]}
    />
  );
}
