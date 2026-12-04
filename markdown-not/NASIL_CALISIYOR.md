# Margin · Nasıl çalışıyor? (mülakat notu)

## Ne yapar?
İnternetsiz çalışan bir Markdown not defteri. Notlar tarayıcının IndexedDB veritabanında durur, her tuşta kaydedilir. Yanda canlı önizleme var, `#etiket` yazınca etiket oluşur, arama başlık ve gövdede arar. PWA olduğu için telefona/bilgisayara uygulama gibi yüklenir, bir kez açıldıktan sonra internet olmadan da açılır.

## Dosyalar ne işe yarar?
| Dosya | Görevi |
|---|---|
| `src/lib/notes.ts` | Saf fonksiyonlar: başlık çıkarma, etiket bulma, özet, kelime sayısı, arama sıralaması, yedek dosyasını doğrulama |
| `src/lib/format.ts` | Editör araç çubuğunun mantığı: seçili metni kalın yap / geri al, liste devam ettir, görev kutusunu işaretle |
| `src/lib/db.ts` | Dexie ile IndexedDB şeması (`id, updatedAt, pinned, *tags`) ve ekle/kaydet/sil fonksiyonları |
| `src/components/Sidebar.tsx` | Arama kutusu, etiket çipleri, not listesi, boş ve "sonuç yok" ekranları |
| `src/components/Editor.tsx` | Araç çubuğu, yazı alanı, Write/Split/Preview, alt bilgi (kelime, okuma süresi, görevler) |
| `src/components/Preview.tsx` | react-markdown + remark-gfm ile önizleme; tıklanabilir görev kutuları |
| `vite.config.ts` | Vite + Tailwind + PWA eklentisi (manifest, service worker), vendor parçalama |
| `src/App.test.tsx` | Gerçek kullanıcı akışları, sahte IndexedDB (fake-indexeddb) üzerinde |

## En ilginç 3 teknik karar
1. **Veritabanı tek doğruluk kaynağı.** Not listesini React state'inde tutmadım; `useLiveQuery` IndexedDB değiştiğinde sorguyu kendisi yeniden çalıştırıyor. Kaydet, sabitle, içe aktar, geri al: hepsi sadece veritabanına yazıyor, ekran kendiliğinden güncelleniyor. Senkron hatası çıkacak ikinci bir kopya yok.
2. **Editör mantığı saf fonksiyon.** `applyFormat(text, selStart, selEnd, 'bold')` yeni metni ve yeni seçimi döndürüyor. React’e bağlı değil, birim testlerle kontrol ediliyor; bileşen sadece sonucu uygulayıp imleci `useLayoutEffect` ile yerine koyuyor.
3. **Güvenlik: not içeriği güvenilmez veri.** react-markdown ham HTML çizmiyor ve `javascript:` linklerini temizliyor (bunun için test var). İçe aktarılan JSON yedekte her alan tek tek doğrulanıyor; bozuk kayıtlar atlanıyor, çakışan id'ler yenileniyor.

## Bu soruyu sorarlarsa
**S: localStorage yerine neden IndexedDB?**
C: localStorage senkron çalışır, ana thread'i bloklar, yaklaşık 5 MB sınırı vardır ve sadece string tutar. IndexedDB asenkron, çok daha büyük kotalı, nesne saklar ve indeks destekler. Etiketler için `*tags` çok değerli (multi-entry) indeks kullandım.

**S: Uygulama internetsiz nasıl açılıyor?**
C: vite-plugin-pwa build sırasında Workbox ile bir service worker üretiyor. Service worker JS/CSS/HTML dosyalarını önbelleğe alıyor ve sayfa istekleri için `index.html`'e düşüyor. Veriler zaten cihazda olduğu için uygulama tamamen çevrimdışı çalışıyor. `registerType: 'autoUpdate'` ile yeni sürüm arka planda yükleniyor.

**S (React): `useDeferredValue` ve `key` burada ne işe yarıyor?**
C: Önizleme uzun notlarda pahalı; `useDeferredValue` yazı alanını öncelikli tutup önizlemeyi bir sonraki boş anda çiziyor, böylece yazarken takılma olmuyor. Editörü `key={note.id}` ile çiziyorum: başka nota geçince React bileşeni sıfırdan kuruyor ve yerel metin state'i kendiliğinden yeni notla başlıyor, ek `useEffect` senkronu gerekmiyor.

**S (React): React 19'da ne değişti, sen ne kullandın?**
C: `ref` artık normal bir prop; `Sidebar` arama kutusunun ref'ini `forwardRef` olmadan alıyor.
