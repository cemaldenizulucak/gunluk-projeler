# Position Size & Risk Calculator: nasıl çalışıyor?

## Ne yapar?
Trader'ın en temel sorusunu cevaplar: "Bu işlemde ne kadar almalıyım?" Bakiye, risk (yüzde ya da tutar), giriş ve stop girilir; uygulama pozisyon büyüklüğünü, stop olursa kaybı (komisyon dahil), 3 hedefe kadar kâr ve R:R oranını, kaldıraçta gereken marjini ve tahmini likidasyon fiyatını hesaplar. Canlı fiyat Binance'in anahtarsız API'sinden gelir; planlar tarayıcıda saklanır ve CSV'ye aktarılır.

## Dosyalar
- `src/app/lib/risk.ts`: bütün hesap. Angular'dan bağımsız saf fonksiyonlar (`calculate`, `validateTrade`, `riskLadder`, `liquidationPrice`).
- `src/app/lib/history.ts`: kaydedilen planın modeli, localStorage'dan gelen JSON'u güvenli okuma, CSV dışa aktarma.
- `src/app/lib/price.ts`: `PriceService` (HttpClient + RxJS), "btc" → "BTCUSDT" çevirisi, hata mesajları.
- `src/app/plan-store.ts`: planlar, taslak ve tema; signals + localStorage.
- `src/app/components/trade-form.*`: Reactive Form, hedefler için `FormArray`, canlı fiyat butonu.
- `result-panel.ts`, `price-ladder.ts` (SVG fiyat haritası), `risk-table.ts`, `plan-list.ts`: sonuç ekranları.
- `*.spec.ts`: 30 test (hesap, doğrulama, API hataları, kullanıcı akışları).

## En ilginç 3 teknik karar
1. **Komisyon riskin içinde:** Formül `adet = risk / (|giriş − stop| + komisyon × (giriş + stop))`. Komisyonu hesaba katmazsan stop olduğunda planladığından fazla kaybedersin. Adet de borsanın adım büyüklüğüne *aşağı* yuvarlanıyor; böylece gerçek risk hiçbir zaman planı aşmıyor.
2. **Tek doğrulama kaynağı:** Formun grup doğrulayıcısı (`tradeRules`) ile hesap motoru aynı `validateTrade()` fonksiyonunu kullanıyor. Kural bir yerde değişince form da hesap da aynı anda değişiyor, test de tek yerde.
3. **Signals ile türetilmiş durum:** `App` içinde taslak bir `signal`; `errors` ve `result` bundan `computed()`. Elle subscribe/unsubscribe yok, zoneless çalışıyor, her tuş vuruşunda sadece değişen kısım yeniden çiziliyor.

## Bu soruyu sorarlarsa
- **"Angular'da signals ile RxJS'in farkı ne, neden ikisini de kullandın?"** Signals senkron durum için (form taslağı, sonuç, tema): basit, otomatik bağımlılık takibi. RxJS zaman içinde gelen olaylar için (HTTP isteği, `timeout`, `catchError`). İkisini `toSignal` ile birleştirdim.
- **"Zoneless change detection ne demek?"** Zone.js her async olaydan sonra bütün ağacı kontrol ederdi. Zoneless'ta Angular sadece bir signal değişince ya da bir event gelince ilgili bileşeni günceller; daha hızlı ve öngörülebilir. Bileşenlerim `OnPush`.
- **"Hesabın doğru olduğunu nasıl biliyorsun?"** Hesap saf fonksiyonda, elle doğrulanabilir örneklerle test ediliyor: komisyonsuz 1000$ bakiyede %2 risk, 50.000 giriş / 49.000 stop → 0,02 BTC. Long/short, çoklu hedef, likidasyon ve uyarılar için ayrı testler var; API hatalarını `HttpTestingController` ile taklit ediyorum.
