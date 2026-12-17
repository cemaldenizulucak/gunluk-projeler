# Task List Pro · Nasıl çalışıyor (mülakat notu)

## Ne yapar?
Klavyeyle kullanılan, erişilebilir bir görev listesi. Tek satıra `Rapor gönder !high @fri #work` yazınca öncelik, son tarih ve etiketi kendisi ayırır. Görünümler (Bugün, 7 gün, Gecikmiş, Tamamlanan), arama, filtre, sıralama, geri al, JSON dışa/içe aktarma ve koyu tema var. Veriler tarayıcıda (localStorage) kalır.

## Dosyalar ne işe yarar?
- `src/app/lib/` → Angular'dan bağımsız saf TypeScript: `quick-add.ts` (satır ayrıştırıcı), `dates.ts` (tarih hesapları), `filter.ts` (görünüm/arama/sıralama), `shortcuts.ts` (klavye haritası), `validate.ts` (yedek dosyası doğrulama).
- `task.store.ts` → NgRx SignalStore: görevler (`withEntities`), filtreler ve seçim (`withState`), görünen liste ve sayılar (`withComputed`), aksiyonlar (`withMethods`), açılışta yükleme ve otomatik kayıt (`withHooks`).
- `storage.ts` → `TASK_STORAGE` ve `TODAY` injection token'ları (testte bellek deposu ve sabit tarih verilir).
- `components/` → görev satırı, düzenleme penceresi, odak tuzaklı modal, kısayol yardımı.
- `app.ts` → sayfa düzeni, hızlı ekleme ve tek `document:keydown` dinleyicisi.

## En ilginç 3 teknik karar
1. **İş mantığı saf fonksiyonlarda.** Ayrıştırıcı, filtre ve klavye haritası framework'süz; birim testleri TestBed'siz ve hızlı. Store bu fonksiyonları çağıran ince bir katman.
2. **Geri al = anlık görüntü.** Her değişiklikten önce görev listesinin kopyası alınıyor; geri almak tek satır (`setAllEntities`). Komut deseni yazmaktan çok daha basit ve tek adımlık undo için yeterli.
3. **Erişilebilirlik baştan tasarlandı.** Listede "roving tabindex" (Tab ile tek durak, içeride J/K), her değişiklik `aria-live` ile okunuyor, modal odak tuzağı kuruyor ve kapanınca odağı geri veriyor. Yazı yazarken kısayollar kapanıyor.

## Bu soruyu sorarlarsa
- **"Neden NgRx SignalStore, düz servis + signal değil?"** → Entity işlemleri (`addEntity`, `updateEntity`, `removeEntity`) hazır geliyor, state/computed/method/hook ayrımı kodu düzenli tutuyor ve Redux'taki action/reducer kalıbı olmadan sinyallerle çalışıyor. Uygulama büyürse özellikleri `signalStoreFeature` ile paylaşabilirim.
- **"Angular'da signals ve zoneless change detection ne kazandırıyor?"** → Zone.js her async olaydan sonra tüm ağacı kontrol ederdi; zoneless'ta Angular sadece okunan bir sinyal değişince ilgili bileşeni yeniden çiziyor. `computed` sonuçları önbellekte tutuyor; mesela görünen liste sadece görevler ya da filtre değişince yeniden hesaplanıyor.
- **"Bu uygulamayı nasıl test ettin?"** → İki katman: saf fonksiyonlara birim testi (tarihler, ayrıştırıcı, sıralama), uygulamaya TestBed ile akış testi (klavyeyle gezinme, tamamla/sil/geri al, düzenleme formu doğrulaması). Depolama ve "bugün" DI token'ı olduğu için testte sahte depo ve sabit tarih veriyorum; testler her gün aynı sonucu veriyor.
