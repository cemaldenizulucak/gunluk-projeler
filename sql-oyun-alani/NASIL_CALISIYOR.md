# Rowlight (SQL Playground) · Nasıl çalışıyor?

## Ne yapar?
Tarayıcının içinde gerçek bir SQLite veritabanı çalıştıran SQL editörü. Sunucu yok: SQLite, WebAssembly olarak sayfaya iniyor. İki örnek veritabanı var (kahve dükkânı, 20.000 bisiklet yolculuğu); CSV ya da .sqlite dosyası da açılabiliyor. Hatalı kelimenin altını çiziyor, sorgunun nasıl çalışacağını (Explain) sade dille anlatıyor, 12 alıştırmayı otomatik kontrol ediyor.

## Dosyalar
| Dosya | Görevi |
|---|---|
| `src/engine/engine.ts` | Sorguları çalıştırır, şemayı okur, veritabanının kopyasını (snapshot) alır |
| `src/engine/worker.ts`, `client.ts` | Motoru Web Worker'da çalıştırır; sayfa ile worker arasındaki Promise'li çağrılar ve iptal |
| `src/engine/tokenizer.ts` | SQL'i parçalara ayırır, metni tek tek sorgulara böler |
| `src/engine/errors.ts` | Hatanın yerini bulur, "Did you mean…" önerisi üretir |
| `src/engine/csv.ts` | CSV okuma, ayraç ve sütun tipi bulma |
| `src/engine/plan.ts`, `compare.ts` | Sorgu planını açıklama, alıştırma cevabını karşılaştırma |
| `src/data/*` | Sabit tohumdan üretilen örnek veriler, alıştırmalar |
| `src/state/store.ts` | Uygulamanın bütün işlemleri (Zustand) |
| `src/components/*` | Editör, sonuç tablosu, paneller, içe aktarma penceresi |

## En ilginç teknik kararlar
1. **Durdur düğmesi worker'ı kapatır.** WebAssembly içinde çalışan bir sorgu dışarıdan durdurulamaz. Bu yüzden worker sonlandırılıyor, yenisi son kaydedilmiş kopyayı açıyor. Kopya, veriyi değiştiren her çalıştırmadan sonra alınıyor; aynı kopya IndexedDB'ye de yazılıyor. Yani iptal ve kalıcı kayıt tek mekanizma.
2. **Hatanın yerini SQLite'ın kendi ayrıştırıcısı buluyor.** SQLite sadece `near "x": syntax error` diyor, konum vermiyor. Kelimenin geçtiği her yer için metni o kelimeye kadar kesip tekrar hazırlatıyorum. Doğru parça "incomplete input" verir; aynı hatayı tekrarlayan ilk parça hatanın yeridir.
3. **Arayüz motoru bir arayüz (interface) üzerinden tanıyor.** `DbClient`'ın uygulamadaki hali worker, testteki hali aynı motorun worker'sız hali. Böylece bileşen testleri sahte veri yerine gerçek SQLite ile çalışıyor.
4. **Paylaşılan link kendi kendine çalışmaz.** Linkteki sorgu veri silebilir; o yüzden sadece editöre yazılır, çalıştırmak kullanıcıya kalır.

## Mülakatta sorulabilecekler
**S: Neden Web Worker?**
C: JavaScript tek iş parçacığında çalışır; ağır bir sorgu sayfayı dondururdu. Worker'da çalışınca sayfa akıcı kalıyor ve Durdur düğmesine basılabiliyor. Veritabanı kopyasını gönderirken belleği kopyalamak yerine devrediyorum (transferable), büyük dosyada fark ediyor.

**S: CodeMirror gibi React dışı bir kütüphaneyi React'e nasıl bağladın? (React)**
C: Editör `useEffect` içinde bir kez kuruluyor ve temizlikte yok ediliyor. Olay fonksiyonları `useEffectEvent` ile okunuyor; böylece her render'da editörü yeniden kurmadan güncel fonksiyon çağrılıyor. Dışarıdan "şunu ekle, şurayı seç" komutları için `useImperativeHandle` ile küçük bir arayüz açtım.

**S: 50.000 satırlık sonucu nasıl gösteriyorsun?**
C: Sanallaştırma ile: sadece ekranda görünen satırlar ve birkaç fazlası DOM'a giriyor. Ekran okuyucular gerçek satır sayısını `aria-rowcount` ile öğreniyor. 50.000'den sonra okumayı kesip bunu kullanıcıya söylüyorum.

**S: İndeks ne işe yarar, projede nerede görülüyor?**
C: `SELECT * FROM orders WHERE customer_id = 42` için Explain önce "SCAN orders" gösterir, yani bütün tablo okunur. `customer_id` üzerine indeks eklenince plan "SEARCH … USING INDEX" olur. Örnek sorgular arasında bu deneme hazır duruyor.
