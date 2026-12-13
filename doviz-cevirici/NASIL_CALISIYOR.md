# Exchange Desk · Nasıl çalışıyor? (mülakat notu)

## Ne yapar?
Avrupa Merkez Bankası'nın (ECB) günlük referans kurlarıyla döviz çevirir. Tutarı yazarken sonuç anında değişir, iki yönlü kur gösterilir. Sık kullanılan çiftler kaydedilir, seçilen çiftin 1 hafta / 30 gün / 3 ay / 1 yıllık grafiği çizilir (en düşük, en yüksek, % değişim). İnternet giderse son kaydedilen kurlarla çalışmaya devam eder ve bunu açıkça söyler. Bağlantı paylaşılabilir: `#/USD/TRY/1250`.

## Dosyalar
- `lib/money.ts`: tutar okuma (`1.234,56` ve `1,234.56` ikisi de), çapraz kur, para ve kur biçimlendirme. Saf fonksiyonlar.
- `lib/series.ts`: zaman serisini çiftin kur çizgisine çevirme, istatistik, SVG çizim koordinatları, tarih hesapları (UTC).
- `lib/pairs.ts`: favori ekle/çıkar, localStorage'dan gelen veriyi doğrulama, URL hash okuma/yazma.
- `rates.service.ts`: HttpClient ile Frankfurter API; zaman aşımı, anlaşılır hata mesajları, çevrimdışı yedek, geçmiş önbelleği.
- `converter.store.ts`: uygulamanın durumu. Signal'ler, computed'lar ve iki `rxResource` (güncel kurlar, geçmiş).
- `components/`: çevirici kartı, grafik, kayıtlı çiftler, popüler para birimleri listesi, para birimi seçici.

## En ilginç teknik kararlar
1. **Tek istekle bütün çiftler.** ECB her şeyi EUR'ya göre yayınlıyor. USD→TRY = TRY kuru / USD kuru. Bu yüzden `/latest` bir kez çekiliyor; çift değiştirmek ya da yer değiştirmek yeni istek atmıyor, anında hesaplanıyor.
2. **`rxResource` ile asenkron durum.** Geçmiş verisi `from`, `to` ve aralık signal'lerine bağlı. Biri değişince Angular isteği kendisi yeniden atıyor, eskisini iptal ediyor. Yükleniyor / hata / tekrar dene ekranları `isLoading()`, `status()`, `error()`, `reload()` ile tek yerden yönetiliyor; elle `subscribe` ve `unsubscribe` yok.
3. **Çevrimdışı çalışma.** Her başarılı istek kaydediliyor. Ağ hatasında servis hata fırlatmak yerine kayıtlı tabloyu `stale: true` işaretiyle dönüyor, ekranda sarı uyarı çıkıyor.

## "Bu soruyu sorarlarsa"
**S: Signal, computed ve effect farkı nedir? Burada nerede kullandın?**
C: `signal` değiştirilebilir değer (tutar, para birimleri, favoriler). `computed` ondan türeyen ve sadece bağımlılıkları değişince yeniden hesaplanan değer (kur, sonuç, istatistik). `effect` dış dünyaya yan etki için: localStorage'a yazma ve URL hash'ini güncelleme. Hesaplamayı effect'e koymadım, çünkü o computed'ın işi.

**S: Zoneless Angular'da değişiklik algılama nasıl tetikleniyor?**
C: Zone.js her async işi izlemiyor; Angular, şablonda okunan bir signal değişince ya da bir olay (tıklama, input) gelince ilgili bileşeni yeniden çiziyor. Bu yüzden tüm durum signal'lerde. Testlerde de `TestBed.tick()` ile bunu elle ilerletiyorum.

**S: API hatalarını ve testleri nasıl ele aldın?**
C: Servis `timeout` ve `catchError` ile her hatayı kullanıcıya anlamlı bir cümleye çeviriyor (bağlantı yok, para birimi yok, çok fazla istek). Testlerde gerçek ağ yok: `HttpTestingController` ile isteğin URL'sini ve parametrelerini kontrol edip sahte cevap veya hata dönüyorum. Toplam 49 test var; iş mantığı saf fonksiyonlarda olduğu için çoğu Angular'sız birim testi.
