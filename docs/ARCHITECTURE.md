# NEXORA — Mimari Tasarım ve Geliştirme Yol Haritası

**Slogan:** *NEXORA — Think. Write. Understand.*
**Durum:** PHASE 1 (Temel Altyapı) & PHASE 2 (Stylus Engine Prototipi)

---

## 1. Proje Mimarisi ve Teknoloji Seçimleri

NEXORA, Windows üzerinde geliştirilip ilk etapta **iPad Air 4 + Apple Pencil 2 + Safari / PWA** ortamında çalışacak, modüler ve özellik tabanlı (*feature-sliced*) bir web uygulaması olarak tasarlanmıştır.

| Katman | Teknoloji | Gerekçe |
| --- | --- | --- |
| Arayüz | React 19 + TypeScript (Strict) | Tip güvenliği, bileşen yeniden kullanılabilirliği, sürdürülebilirlik |
| Build & Dev | Vite 6 | Hızlı HMR, düşük paketleme süresi, kolay yerel ağ (`--host`) iPad testi |
| Durum Yönetimi | Zustand | Hafif, React yeniden render sayısını sınırlayan seçici (*selector*) abonelikleri |
| Stil | Modern CSS + Design Tokens | Sıfır runtime maliyeti, açık/koyu tema desteği, kolay iPad responsive yönetimi |
| Kalem Motoru | HTML Canvas (3 katmanlı) + Pointer Events API | Minimum gecikme, aktif çizimde committed katmanı yeniden çizmeme |
| Kalıcı Depolama | IndexedDB (`idb`) | Offline-first, büyük stroke/PDF verileri için güvenilir yerel depolama |
| PWA / Offline | Web App Manifest + Service Worker | iPad Ana Ekrana Ekleme, çevrimdışı açılış ve çalışma |
| Test & Kalite | Vitest + jsdom + fake-indexeddb + ESLint | Saf motor çekirdeğinin ve depolama katmanının hızlı birim testleri |
| Gelecek Modüller | PDF.js (Phase 4), OCR (Phase 5), Backend Proxy (Phase 5/7) | API anahtarlarını frontend'e gömmeden güvenli çeviri/AI entegrasyonu |

### Modül İzolasyon Kuralları
- `features/stylus`: DOM/React bağımsız saf matematik, smoothing, hit-test, history ve capability detector çekirdeğini barındırır. `notebook` ve `pdf-center` aynı motoru kullanır.
- `services/storage`: Tüm IndexedDB şeması, repository katmanı ve JSON yedekleme işlemleri burada izole edilir.
- `services/translation`, `services/ai`, `services/ocr`: İleriki aşamalarda sağlayıcıdan bağımsız (*provider abstraction*) arayüzlerle dış dünyaya açılacaktır. Frontend kodunda API anahtarı **hiçbir zaman** bulunmaz.
- `services/cloud-storage`: Google Drive (birincil bulut PDF kaynağı) ve gelecekteki iCloud Drive gibi sağlayıcılar için bağımsız `CloudStorageProvider` soyutlama katmanı. Orijinal PDF kaynağı ile kullanıcının yerel IndexedDB annotation verisi birbirinden tamamen ayrık tutulur.

---

## 2. Klasör Yapısı

```text
c:\AI\Gemini\NEXORA\
├── docs/
│   └── ARCHITECTURE.md
├── public/
│   ├── manifest.webmanifest
│   ├── sw.js
│   └── icons/
│       └── nexora-icon.svg
├── src/
│   ├── app/
│   │   ├── App.tsx
│   │   └── AppShell.tsx
│   ├── components/
│   │   ├── NexoraLogo.tsx
│   │   ├── PhasePlaceholder.tsx
│   │   └── SaveStatusBadge.tsx
│   ├── features/
│   │   ├── ai-assistant/
│   │   ├── dictionary/
│   │   ├── library/
│   │   ├── notebook/
│   │   ├── pdf-center/
│   │   ├── settings/
│   │   ├── smart-translate/
│   │   └── stylus/
│   │       ├── capabilities/
│   │       │   ├── detector.ts
│   │       │   ├── types.ts
│   │       │   └── __tests__/detector.test.ts
│   │       ├── components/
│   │       │   ├── StylusDiagnosticsPanel.tsx
│   │       │   └── StylusToolbar.tsx
│   │       └── engine/
│   │           ├── hitTest.ts
│   │           ├── history.ts
│   │           ├── renderer.ts
│   │           ├── smoothing.ts
│   │           ├── StylusCanvas.tsx
│   │           ├── types.ts
│   │           └── __tests__/
│   ├── hooks/
│   │   └── useAutoSave.ts
│   ├── services/
│   │   ├── ai/
│   │   ├── cloud-storage/       # Phase 4B: CloudStorageProvider & Google Drive adapter
│   │   ├── ocr/
│   │   ├── storage/
│   │   │   ├── backupService.ts
│   │   │   ├── db.ts
│   │   │   ├── settingsRepository.ts
│   │   │   ├── strokeRepository.ts
│   │   │   └── __tests__/strokeRepository.test.ts
│   │   └── translation/
│   ├── stores/
│   │   ├── useAppStore.ts
│   │   └── useStylusStore.ts
│   ├── styles/
│   │   ├── global.css
│   │   ├── layout.css
│   │   └── tokens.css
│   ├── types/
│   │   ├── navigation.ts
│   │   └── notebook.ts
│   ├── utils/
│   │   └── id.ts
│   └── main.tsx
├── index.html
├── package.json
├── tsconfig.json
├── tsconfig.app.json
├── tsconfig.node.json
├── vite.config.ts
├── vitest.config.ts
└── eslint.config.js
```

---

## 3. Geliştirme Aşamaları Görev Listesi

- [x] **PHASE 1 — Temel Altyapı**
  - [x] React + TypeScript (strict) + Vite kurulumu
  - [x] PWA manifest, ikon ve offline-first Service Worker
  - [x] Tasarım token sistemi (koyu lacivert, buz mavisi, açık/koyu tema)
  - [x] iPad-öncelikli katlanabilir ana navigasyon (Library, Notes, PDF Center, Dictionary, AI Assistant, Settings)
  - [x] IndexedDB şeması (`idb`) ve repository katmanı
  - [x] Debounced otomatik kayıt + `visibilitychange` / `pagehide` flush + JSON yedekleme/geri yükleme
- [x] **PHASE 2 — Stylus Engine (Prototip)**
  - [x] Stylus Capability Layer (sahte özellik taklidi olmadan)
  - [x] 3 katmanlı HTML Canvas (şablon / kalıcı çizimler / aktif çizim)
  - [x] Pointer Events + `getCoalescedEvents` desteği
  - [x] Basınç ve eğim verilerinin yakalanması & araçlara göre çizgi kalınlığı/opaklık eğrisi
  - [x] Kalem / parmak ayrımı ve avuç içi engelleme (`touchType === 'stylus'` + aktif kalem kilidi)
  - [x] Sayfa kaydırma ile yazım çakışmaması
  - [x] Vektörel stroke silgi (AABB hızlı eleme + segment mesafesi)
  - [x] Undo / Redo (`HistoryManager`, bellek sınırlı)
  - [x] Canlı Stylus Diagnostics paneli (iPad Air 4 Safari doğrulaması için)
  - [ ] **Gerçek iPad Air 4 + Apple Pencil 2 Safari saha testi (tamamlanmadan Phase 2 kapanmış sayılmaz)**
- [x] **PHASE 3 — Digital Notebook**
  - [x] Klasör / alt klasör ve defter yönetimi (`LibraryView` + `notebookRepository`)
  - [x] 9 sayfa şablonu (Boş, Çizgili, Kareli, Noktalı, Cornell, Haftalık/Günlük Planlayıcı, Toplantı Notu, Serbest)
  - [x] Alan seçme (lasso) ve taşıma, şekil/ok, metin kutusu, görsel ekleme
  - [x] Çoklu sayfa yönetimi (ekleme, silme, çoğaltma, sıralama) ve PDF dışa aktarma (`pdf-lib`)
- [x] **PHASE 4 — PDF Center**
  - [x] **PHASE 4A — PDF.js & Bağımsız Annotation Katmanı**
    - [x] Yerel PDF içe aktarma (bulut bağlantısı olmadan da tam destek)
    - [x] PDF.js entegrasyonu, çoklu sayfa görüntüleme, yakınlaştırma, döndürme, boş sayfa ekleme/gizleme
    - [x] Orijinal PDF'i bozmayan ayrı annotation katmanı (`annotations` store)
    - [x] PDF üzerinde kalem/fosforlu çizim, metin arama ve PDF dışa aktarma (`pdf-lib`)
  - [x] **PHASE 4B — Storage Provider & Google Drive Entegrasyonu**
    - [x] Bağımsız `CloudStorageProvider` arayüzü (`src/services/cloud-storage/`)
    - [x] Google OAuth 2.0 bağlantısı ve dar kapsamlı `drive.file` kapsamı
    - [x] Google Picker API ile Drive içinden PDF seçme ve PDF Center'da listeleme
    - [x] Drive API v3 ile metadata kaydı, kontrollü indirme ve değişiklik algılama (`hasRemoteFileUpdated`)
    - [x] Orijinal PDF'in Drive'da korunması; çizim/notların yerel IndexedDB üzerinde bağımsız saklanması
    - [x] Erişim/oturum/silinme hataları için anlaşılır Türkçe mesajlar
    - [x] İsteğe bağlı Drive açıklama yedeklemesi (`backupAnnotations` / `restoreAnnotations`)
- [x] **PHASE 5 — Smart Translate**
  - [x] PDF metin katmanı çıkarma + lazy `tesseract.js` OCR fallback (koordinatlı kelime kutuları)
  - [x] Tap / Select / Smart Translate araçları
  - [x] Sürüklenebilir, küçültülebilir, telaffuzlu çeviri kartı (`TranslateCard`) ve IndexedDB önbellekleme
  - [x] Tek dokunuşla Kişisel Sözlüğe kaydetme
- [x] **PHASE 6 — Personal Dictionary**
  - [x] Çok dilli kelime modeli (Almanca artikel, çoğul, A1–B2, örnek cümle, CSV dışa aktarma)
  - [x] Filtreleme, arama, kelime kartları, SM-2 aralıklı tekrar, çoktan seçmeli ve hatırlama testleri
- [x] **PHASE 7 — AI Study Assistant**
  - [x] Provider abstraction + yapılandırılabilir proxy (`OpenAiCompatibleProxyProvider`, sıfır gömülü anahtar)
  - [x] 12 çalışma aksiyonu (açıklama, özetleme, soru/test, Almanca düzeltme, gramer, kelime çıkarma, çalışma planı)
  - [x] PDF üzerinde açılır yan panel (`AiStudyDrawer`) ve tek dokunuşla sözlüğe kelime aktarma
- [x] **PHASE 8 — Son Optimizasyon**
  - [x] Lazy-loading (`React.lazy` + dinamik `pdfjs-dist`/`pdf-lib`/`tesseract.js`), IndexedDB v2 migration, SW v3
  - [x] 11/11 Vitest test dosyası (29/29 test), `tsc -b --noEmit`, `eslint .` ve `/nexora/` production build doğrulaması
  - [ ] **Gerçek iPad Air 4 + Apple Pencil 2 Safari saha testi ve canlı Google Drive/AI proxy doğrulaması (kullanıcı onayı bekleniyor)**

### Genişletme Özeti (P0 → P1 → P2 → P3)
- [x] **P0 — Multi-Document Workspace & Drag & Drop**
  - [x] Bölünmüş ekran (`WorkspaceView`, `WorkspacePane`, pointer ile sürüklenebilir ayırıcı, bağımsız sekme/sayfa/yakınlaştırma durumu)
  - [x] Aynı anda iki PDF, PDF + Notebook veya iki farklı Notebook açabilme (ikiden fazla panel destekleyecek `panes[]` dizisi)
  - [x] Kaydedilebilir çalışma alanı ön ayarları (`workspaceRepository` — CNC, Teknik Dokümantasyon vb.) ve otomatik son oturum kurtarma
  - [x] Belgeler arası Drag & Drop (`application/x-nexora-transfer`) + iPadOS dokunmatik alternatif (`Aktar` / `Yapıştır`) + tıklanabilir kaynak bağlantısı (`ContentSourceRef` — dosya adı, sayfa, Drive ID, tarih)
  - [x] Mühendislik öğeleri: düzenlenebilir tablo (`table`) ve formül/ölçüm kartı (`formula`)
- [x] **P1 — Knowledge Hub & Smart Search**
  - [x] Belge ve not bağlantıları, konu/etiket yönetimi, merkezi akıllı arama (PDF, defter, tablo, formül, not, etiket) ve SVG Knowledge Graph önizleme
- [x] **P2 — Kaynak Gösterimli AI Document Assistant**
  - [x] Çoklu PDF / defter analizi, karşılaştırma, ortak nokta, çelişki/eksik tespiti ve zorunlu `[Kaynak: <Belge>, s.<N>]` atıf kuralı (`documentAssistant.ts`)
- [x] **P3 — Altyapı Hazırlığı**
  - [x] `AudioNoteSession` ve `AudioTranscriptionProvider` arayüzleri (`src/types/audio.ts`, `src/services/audio/index.ts`)
  - [x] *Not:* Ürün kapsamı kararı gereği Smart Translate yalnızca belge okuma/anlama yardımcısı olarak tutulur. Book Library ve Study Tracker modülleri kapsam dışındadır.
- [x] **PDF Studio Genişletmesi (Metin Düzenleme, Form, İmza, Sayfa İşlemleri)**
  - [x] **3 ayrık metin düzenleme yöntemi:** `native-text-edit` (PDF.js metin katmanı tespiti + arka plan renk örnekleme + Unicode yeniden basım), `ocr-text-edit` (taranmış PDF üzerinde Tesseract.js OCR kutuları), `overlay-text` (yeni bağımsız metin kutusu)
  - [x] Font ailesi (Sans/Serif/Mono), boyut, renk, hizalama, sil/geri al, sürükle/boyutlandır
  - [x] **Teknik dürüstlük notu:** Gömülü subset PDF fontlarında içerik akışına doğrudan byte düzeyinde yazı enjekte etmek Türkçe karakter ve kerning bozulmalarına yol açabildiğinden, NEXORA mevcut metin alanını örneklenen arka plan rengiyle maskeleyip 2x DPI Unicode katmanla yeni PDF dosyasına basar ve orijinal PDF’i asla bozmaz.
  - [x] Sayfa ve doküman işlemleri (`pdfOperations.ts`): Birleştirme, Bölme, Görsel→PDF, Sıkıştırma (`useObjectStreams`), Çoğaltma, Döndürme, Kırpma (`cropBox`), AcroForm alan algılama/doldurma, İmza pad (`SignatureModal`), Şekil/Ok, PNG sayfa indirme
  - [x] Düzenlenmiş PDF’yi Google Drive’a **yeni dosya** olarak dışa aktarma (`uploadNewPdfFile`)
- [x] **Batch Processing, Advanced Search & Export Center (IndexedDB v4, `jszip`)**
  - [x] **Batch Processing (`src/features/batch/`):** Çoklu PDF/görsel kuyruğu, Drag & Drop + Kütüphane + Google Drive, Merge/Split/Rotate/Delete/Reverse/Compress/PDF↔Görsel/Filigran/Sayfa No/Üst-Altbilgi/Metadata/OCR/Adlandırma, hata izolasyonu, Duraklat/İptal, tekil ve ZIP indirme
  - [x] **Advanced Search (`src/features/search/` + `searchIndexRepository.ts`):** Kalıcı offline `searchIndex` (PDF metin, OCR, defter içeriği, açıklama/not, başlık, etiket), tarih/tür/kaynak/klasör/bölüm filtreleri, `<mark>` vurgulama, doğrudan Workspace sayfasına atlama, isteğe bağlı kaynak gösterimli AI Anlamsal Arama
  - [x] **Export Center (`src/features/export-center/`):** PDF (düzenlenmiş, orijinal, seçili sayfa, birleşik, sıkıştırılmış, AES-256-GCM şifreli paket), Notebook (PDF/PNG/JPG/DOCX/Markdown + kayıp uyarıları), PDF→DOCX/XLSX, Görsel→PDF, Çalışma Alanı ZIP paketi ve doğrulanabilir tam NEXORA ZIP yedekleme/geri yükleme
- [x] **Advanced PDF Modification Engine (FAZ 2–10, `src/features/pdf-center/engine/`)**
  - [x] `textEditingEngine.ts`, `imageEditingEngine.ts`, `objectEditingEngine.ts` (kalın/italik/altı çizili, satır aralığı, hizalama/dağıtma, gruplama, kilitleme, z-index, PDF gömülü görsel tespiti)
  - [x] `findReplaceEngine.ts` (native vs OCR ayrık Bul & Değiştir + önizleme)
  - [x] `pageManagementEngine.ts` (A4/A3/A5/Letter/Legal boyutlandırma, 2-up/4-up N-up, sayfa bölme, dış PDF’den sayfa alma)
  - [x] `layerEngine.ts` (8 standart katman + özel katman + PDF.js OCG algılama; *not: `pdf-lib` yeni OCG yazmadığından dışa aktarmada görünür katmanlar birleştirilir*)
  - [x] `measurementEngine.ts` (2 nokta ölçek kalibrasyonu, kalibrasyonsuz ölçüm koruması, mesafe/çap/yarıçap/açı/alan/çevre, GD&T sembol kütüphanesi, `.md` inceleme raporu)
  - [x] `securityEngine.ts` & `optimizationEngine.ts` (hassas bilgi tarama, metadata temizleme, **gerçek kalıcı raster redaksiyon + çıktı metin doğrulaması**, yapı kontrolü, kalite/DPI sıkıştırma)
  - [x] `cleanupEngine.ts` (boş sayfa tespiti, auto-crop, font/link analizi, koordinat tabanlı tablo → XLSX)
  - [x] `historyEngine.ts` (dosya kopyalamadan komut/snapshot tabanlı Undo/Redo, adıma atlama ve kayıt noktaları)

---

## 4. Stylus Capability Layer Mimarisi

Web uygulaması donanım özelliklerini varsayamaz; her özellik gerçek tarayıcı API kontrolü veya canlı olay kanıtı ile sınıflandırılır:

- **`supported`**: Tarayıcı API'si veya gerçek donanım olayı ile doğrulandı.
- **`unverified`**: Tarayıcı API'si mevcut olabilir ancak henüz o cihazdan gerçek `pen` olayı alınmadı.
- **`unsupported`**: Mevcut Web/Safari ortamında sağlanmıyor; arayüzde aktifmiş gibi **asla** gösterilmez.

`StylusCapabilityDetector` şu alanları izler:
- `pointerEvents`, `coalescedEvents`, `predictedEvents` (ilk açılışta API kontrolü)
- `penInput`, `pressure`, `tilt`, `hover`, `barrelRoll` (gerçek `pointerType === 'pen'` olaylarıyla canlı doğrulama)
- `squeeze`, `hapticFeedback` (iPad Safari Web ortamında şu an `unsupported`)

Canlı telemetri (`StylusTelemetry`) son `pointerType`, basınç (`pressure`), `tiltX`/`tiltY`, `twist`, `coalescedCount`, aktif işaretçi sayısı, reddedilen avuç içi teması (`rejectedPalmEvents`) ve kare hızını (`fps`) raporlar.

---

## 5. Apple Pencil 2 -> Apple Pencil Pro Genişleme Altyapısı

1. **Çekirdek (Apple Pencil 2 — Bugün):** Standart Pointer Events (`pen`, `pressure`, `tiltX`, `tiltY`, `getCoalescedEvents`) üzerinden düşük gecikmeli çizim ve basınç hassasiyeti.
2. **İsteğe Bağlı Adapter Arayüzü (`StylusExtensionAdapters`):** Gelecekte Safari/iPadOS veya native bir kabuk (ör. WKWebView + Swift köprüsü) gerçek destek sunduğunda devreye girecek bağımsız kancalar:
   - `onHover`: `buttons === 0` ile gelen gerçek `pen` hareketlerinde imleç önizlemesi.
   - `onSqueeze`: Donanım sıkma olayı geldiğinde araç menüsü tetikleyicisi.
   - `onBarrelRoll`: Gerçek `twist !== 0` açısı geldiğinde fırça açısı dönüşümü.
   - `onHaptic`: Yalnızca gerçek native/web haptic köprüsü mevcutsa geri bildirim.
3. **Sıfır Taklit Kuralı:** Desteklenmeyen Apple Pencil Pro özellikleri arayüzde sahte düğme veya simülasyon olarak sunulmaz; Diagnostics panelinde açıkça `unsupported` veya `unverified` olarak görünür.
4. **Native Taşınabilirlik:** `smoothing.ts`, `hitTest.ts`, `history.ts` ve `Stroke` veri modeli React veya tarayıcıya bağımlı değildir; ileride native uygulamaya geçildiğinde aynı ürün mantığı doğrudan korunabilir.

---

## 6. iPad Air 4 Safari İlk Prototip Kapsamı ve Test Planı

### Prototip Kapsamı
1. Apple Pencil 2 ile düşük gecikmeli, basınç duyarlı yazı yazma (4 kalem karakteri: Dolma, Tükenmez, Kurşun, Fosforlu).
2. Kalem ve parmak ayrımı + avuç içi koruma (`Sadece Kalem` modunda parmak sayfayı kaydırır, kalem çizer).
3. Vektörel stroke silgi ve sınırlı bellekli Undo / Redo.
4. Yazım sırasında sayfanın yanlışlıkla kaydırılmaması veya metin seçme büyütecinin açılmaması.
5. IndexedDB otomatik kayıt (sayfa yenilense/kapansa da çizimler korunur).
6. Canlı Stylus Diagnostics paneli ile donanım olaylarının doğrulanması.

### iPad Air 4 Test Prosedürü
1. Windows bilgisayarda `npm run dev` çalıştırıp aynı Wi-Fi ağındaki iPad Safari'den konsolda görünen `http://<BILGISAYAR_IP>:5173` adresini açın.
2. (İsteğe bağlı) Safari **Paylaş → Ana Ekrana Ekle** ile PWA modunda da test edin.
3. Sağ üstteki **Tanılama** düğmesini açıp aşağıdaki kontrolleri işaretleyin:
   - [ ] Apple Pencil ile yazarken `pointerType: pen` ve değişken `pressure` değeri görünüyor.
   - [ ] Bastırma arttıkça Dolma Kalem çizgisi belirgin kalınlaşıyor.
   - [ ] Avuç içi ekrana değdiğinde istem dışı çizgi oluşmuyor ve `Reddedilen Avuç İçi` sayacı artıyor.
   - [ ] Kalemle yazarken sayfa istemsiz kaymıyor.
   - [ ] `Sadece Kalem` modunda tek/iki parmakla sayfa akıcı kaydırılıyor.
   - [ ] Silgi çizgileri temiz biçimde siliyor, Undo/Redo doğru çalışıyor.
   - [ ] Sayfayı yenilediğinizde çizimler IndexedDB'den geri yükleniyor.
