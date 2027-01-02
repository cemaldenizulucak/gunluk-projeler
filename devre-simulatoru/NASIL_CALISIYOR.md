# Latchwork (Logic Circuit Simulator) · Nasıl çalışıyor?

## Ne yapar?
Mantık kapılarıyla (AND, OR, NOT...) devre kuruyorsun ve sinyallerin adım adım ilerleyişini izliyorsun. Her kapı cevap vermek için en az bir "tick" bekliyor. Bu yüzden gerçek devrelerdeki kısa süreli yanlış sinyaller (glitch) de görünüyor. Zaman çizelgesinde bir sinyale tıklayınca "Z neden kapalı?" sorusunun cevabı, neden-sonuç zinciri olarak çıkıyor.

Açılıştaki örnekte S anahtarı A ile B arasında seçim yapıyor. İkisi de açık olduğu için lamba hiç sönmemeli, ama bir tick sönüyor. "Selector without a glitch" örneği bunun tek kapıyla nasıl düzeldiğini gösteriyor.

## Dosyalar
| Dosya | Görevi |
|---|---|
| `src/engine/circuit.ts` | Devre, bacak, kablo ve parça tanımları |
| `src/engine/levels.ts` | Kapalı, açık, bilinmiyor; her kapının cevabı |
| `src/engine/netlist.ts` | İç içe parçaları açıp tek düz kapı listesi yapar |
| `src/engine/simulator.ts` | Olay tabanlı simülasyon ve geçmiş kaydı |
| `src/engine/analysis.ts` | Doğruluk tablosu ve glitch bulucu |
| `src/engine/explain.ts` | Neden zincirini ekrandaki devrenin diliyle anlatır |
| `src/editor/router.ts` | Kabloları dik açılı ve çakışmadan çizer |
| `src/editor/edit.ts` | Bağlama, silme, kopyalama, seçimi parçaya çevirme |
| `src/state/store.ts` | Bütün işlemler, geri al, geçmişe bakma (Zustand) |
| `src/components/Canvas.tsx`, `Timeline.tsx` | Devre çizimi ve zaman çizelgesi (SVG) |

## En ilginç teknik kararlar
1. **Olay tabanlı simülasyon.** Her adımda bütün kapılar değil, sadece girişi değişen kapılar hesaplanıyor. Aynı tick'teki değişikliklerin hepsi önce uygulanıyor, kapılar sonra okuyor. Böylece sonuç kapıların listedeki sırasına bağlı değil.
2. **Her değişiklik nedenini saklıyor.** Kapı cevap verirken hangi giriş değişikliğinin buna yol açtığını kaydediyor. "Neden?" sorusu bu bağlantıları geriye doğru takip etmekten ibaret.
3. **Üçüncü seviye: bilinmiyor.** Hafıza devresi ilk açıldığında ne tuttuğu belli değil. Doğruluk tablosunda her satır "bilinmiyor" ile başlıyor; çıkış hâlâ bilinmiyorsa demek ki geçmişe bağlı.
4. **Parçalar simülasyonda düzleştiriliyor.** Aynı parçanın dört kopyası tek çizimden geliyor ama her kopyanın iç sinyalleri ayrı. Bacağın değeri, parçanın yolu (`f2/one` gibi) ile bulunuyor.

## Mülakatta sorulabilecekler
**S: Glitch neden oluşuyor?**
C: S kapanınca alt AND hemen kapanıyor, üst AND ise önce NOT kapısını bekliyor. Aradaki bir tick'te OR'un iki girişi de kapalı kalıyor. A ve B'ye bağlı fazladan bir AND bu arayı kapatıyor.

**S: Sinyaller saniyede 60 kez değişirken React neden yavaşlamıyor? (React)**
C: Simülatör React dışında, kendi içinde değişen bir nesne. Store'daki `version` sayısı artınca ekran yenileniyor. Kapılar ve kablolar `memo` ile sarılı; seviyeler prop olarak kısa bir metin şeklinde gidiyor, metin aynıysa o kapı tekrar çizilmiyor.

**S: `useDeferredValue` nerede işe yarıyor? (React)**
C: Doğruluk tablosu 8 girişte 256 satır ve 2048 anahtar denemesi demek. Devre değişince önce çizim güncelleniyor, tablo düşük öncelikle arkadan geliyor.

**S: Sonsuza kadar değişen bir devrede ne oluyor?**
C: Her kapının gecikmesi en az 1 tick, yani zaman mutlaka ilerliyor ve program kilitlenmiyor. Geçmiş en fazla 20.000 değişiklik tutuyor. Analizlerde de tick sınırı var; durmayan devre tabloda `~` ile gösteriliyor.

**S: Başkasından gelen dosya ya da link güvenli mi?**
C: Zod biçimi kontrol ediyor. Ayrıca kendini içeren parça ve katlanarak büyüyen parça zinciri (küçük dosya, milyarlarca kapı) açılmadan reddediliyor.
