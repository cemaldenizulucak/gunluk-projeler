# Bandscope (Music Visualizer) · Nasıl çalışıyor?

## Ne yapar?
Kullanıcının kendi ses dosyalarını (MP3, WAV, OGG, FLAC, M4A) tarayıcıda çözüp çalar ve canlı olarak üç şekilde çizer: frekans çubukları, osiloskop dalgası, dairesel görsel. Her parça için tempo (BPM), tepe ve RMS ses seviyesi ve seek çubuğunun arkasında küçük bir dalga özeti hesaplanır. Dosya hiçbir yere yüklenmez. Dosya yoksa koddan üretilen özgün bir demo parçası çalınabilir.

## Dosyalar
| Dosya | Görevi |
|---|---|
| `src/audio/engine.ts` | Web Audio sarmalayıcısı: decode, çal/duraklat/sar, analyser |
| `src/store/player.ts` | Çalma listesi, şu anki parça, dosya çözme + analiz (Zustand) |
| `src/store/settings.ts` | Görünüm ayarları; localStorage'a kaydedilir, okurken doğrulanır |
| `src/lib/bands.ts` | FFT → logaritmik bantlar, yumuşatma, tepe çizgileri, vuruş algılayıcı |
| `src/lib/analysis.ts` | Ses seviyesi (dBFS), dalga özeti, tempo tahmini |
| `src/lib/render.ts` | Üç görsel modun saf canvas çizim fonksiyonları |
| `src/lib/synth.ts` | Demo parçasını üreten sentezleyici (davul, bas, pad, arpej) |
| `src/components/*` | Visualizer, Transport, Playlist, SettingsPanel, Dialogs |

## En ilginç teknik kararlar
1. **Animasyon döngüsü React'i render etmiyor.** Saniyede 60 kez `setState` yapmak tüm ağacı yeniden çizerdi. Döngü analyser verisini önceden ayrılmış typed array'lere okur, canvas'a çizer, seviye göstergelerini `ref` ile doğrudan günceller. Süre göstergesi ise saniyede 4 kez motoru sorar.
2. **Logaritmik bantlar.** FFT 1024 eşit aralıklı kutu verir (≈21 Hz), ama kulak logaritmik duyar. Doğrudan çizilse ekranın çoğu tiz seslere giderdi. `createBands` kutuları log ölçekte gruplar, her bandın en az bir kutusu olmasını garanti eder. Çubuklar hızlı yükselip yavaş düşer (ayrı attack/release).
3. **Tempo tahmini (otokorelasyon).** Ses ≈4 ms'lik parçalara bölünür, enerji → log → pozitif fark ("bir şey başladı" eğrisi). Bu eğri kendisiyle kaydırılarak karşılaştırılır; vuruşlar bir periyot sonra üst üste biner. 120 BPM civarına hafif bir tercih yarım/çift tempo hatasını önler. Tık sesleri ve demo parçasıyla test edildi (112 BPM → 112,2).
4. **Analyser ses seviyesinden önce bağlı**: ses kısılsa da görsel çalışır. Web Audio'da kaynak düğümleri tek kullanımlık olduğu için her çal/sar işleminde yeni düğüm yaratılır, konum `AudioContext.currentTime`'dan hesaplanır.

## Mülakatta sorulabilecekler
**S: Saniyede 60 kare çizerken React performansını nasıl korudun?**
C: Çizim React state'inin dışında, `requestAnimationFrame` döngüsünde. Veriler `useRef` ve tekrar kullanılan typed array'lerde; DOM güncellemesi gereken yerde de ref ile doğrudan stil veriyorum. Ayarlar değişince döngü yeniden başlamasın diye ayarların güncel kopyasını da bir ref'te tutuyorum.

**S: `useEffect` temizleme fonksiyonu burada neden önemli? (React)**
C: Döngü `cancelAnimationFrame`, `ResizeObserver.disconnect`, `clearInterval` ve klavye dinleyicisinin kaldırılmasıyla temizleniyor. StrictMode geliştirmede efektleri iki kez çalıştırır; temizlik yoksa iki döngü aynı canvas'a çizer, dinleyiciler birikir.

**S: Web Audio olmayan jsdom'da bunu nasıl test ettin?**
C: İş mantığının hepsi saf TypeScript fonksiyonlarında (bantlar, tempo, ses seviyesi, sentez, ayar doğrulama) ve doğrudan test ediliyor. Bileşen testlerinde `vi.mock` ile motoru aynı arayüze sahip sahte bir motorla değiştirdim; dosya yükleme, bozuk dosya, sıralama, tekrar modu ve klavye kısayolları gerçek kullanıcı akışı gibi test ediliyor. Gerçek tarayıcıda da Playwright ile çaldırıp canvas'ın dolduğunu kontrol ettim.
