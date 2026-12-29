# Barwise (Strategy Backtester) · Nasıl çalışıyor?

## Ne yapar?
Al-sat kurallarını kod yazmadan kuruyorsun (örneğin "kapanış, son 20 mumun en yükseğinin üstündeyse al"). Uygulama kuralları geçmiş mumlarda tek tek deniyor; komisyonu ve fiyat kaymasını düşüyor, işlemleri grafikte ve tabloda gösteriyor. Tune sayfası ayarların yüzlerce halini deniyor, en iyisini verinin ilk %70'inde seçip son %30'unda kontrol ediyor.

## Dosyalar
| Dosya | Görevi |
|---|---|
| `src/engine/indicators.ts` | Ortalamalar, Bollinger, RSI, MACD, ATR |
| `src/engine/signals.ts` | Kuralları her mum için evet/hayıra çevirir |
| `src/engine/backtest.ts` | Simülasyon: emir, stop, hedef, komisyon |
| `src/engine/stats.ts` | Getiri, en büyük düşüş, Sharpe, kâr faktörü |
| `src/engine/sweep.ts` | Ayar taraması, %70/%30 ayrımı, sıralama |
| `src/data/binance.ts`, `csv.ts` | Canlı mumlar ve dosyadan okuma |
| `src/state/store.ts`, `schema.ts` | Durum, geri al, link ve kayıt kontrolü (Zod) |
| `src/components/PriceChart.tsx` | Canvas mum grafiği |

## En ilginç teknik kararlar
1. **Geleceğe bakmıyor.** Kural mum kapanınca okunuyor, emir bir sonraki mumun açılışında doluyor. Bunu bir test koruyor: fiyatları rastgele bir yerden kesince önceki işlemlerin aynen kalması gerekiyor.
2. **Şüphede kötü ihtimal.** Bir mum hem stopa hem hedefe değdiyse hangisi önceydi bilinmez, stop sayılıyor. Fiyat stopun altında açılırsa stop fiyatından değil açılıştan çıkılıyor.
3. **Ayar taraması kendini kontrol ediyor.** Geçmişte en iyi çıkan ayar çoğu zaman şanslı olandır (aşırı uyum, overfitting). O yüzden seçim ilk %70'te yapılıyor, son %30'daki sırası da gösteriliyor.

## Mülakatta sorulabilecekler
**S: Backtest'lerde en sık yapılan hata nedir, sen nasıl önledin?**
C: O anda bilinmeyen bir fiyatı kullanmak. Kapanışa bakıp aynı kapanıştan almak bile hata sayılır. Ben emri bir sonraki açılışta dolduruyorum ve bunu fiyatları kesen bir testle doğruluyorum.

**S: 400 kombinasyon denenirken sayfa neden donmuyor?**
C: Hesap Web Worker'da, arayüzden ayrı bir iş parçacığında. Tarama bir generator; worker aralarda biten sonuçları yolluyor, ilerleme görünüyor. Her ortalama da bir kez hesaplanıp önbellekte tutuluyor. 1.500 mumda 144 ayar denememde yaklaşık 0,2 saniye sürdü.

**S: Canvas'ı React ile nasıl kullandın? (React)**
C: Canvas'ı bir `ref` ile tutuyorum, çizim `useEffect` içinde yapılıyor. React sadece hangi mumların göründüğünü ve imlecin yerini tutuyor. Tekerlek olayını elle bağladım, çünkü React'in dinleyicisi pasif ve sayfanın yakınlaşmasını engelleyemiyor. `useEffectEvent` sayesinde dinleyici bir kez bağlanıyor ama hep güncel değerleri görüyor.

**S: Neden sayılar için `useMemo` kullandın? (React)**
C: Fare grafikte gezerken bileşen sürekli yeniden render oluyor. Backtest'in bağımlılıkları sadece fiyatlar ve kurallar; onlar değişmediyse eski sonuç kullanılıyor.
