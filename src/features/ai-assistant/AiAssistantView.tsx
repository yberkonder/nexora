import { Sparkles } from 'lucide-react';
import { PhasePlaceholder } from '../../components/PhasePlaceholder';

export function AiAssistantView() {
  return (
    <PhasePlaceholder
      icon={Sparkles}
      title="AI Assistant — Yapay Zekâ Çalışma Asistanı"
      phase="PHASE 7"
      description="Sağlayıcıdan bağımsız AI katmanı üzerinden not ve PDF bağlamında çalışan öğrenme asistanıdır. API anahtarları yalnızca güvenli backend proxy üzerinden yönetilecektir."
      plannedItems={[
        'Seçili metin açıklama, sadeleştirme ve özetleme',
        'PDF paragrafından soru ve test oluşturma',
        'Almanca cümle düzeltme ve gramer analizi',
        'Kelime çıkarma ve kişisel çalışma planı',
      ]}
    />
  );
}
