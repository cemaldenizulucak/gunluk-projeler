# Crypto Portfolio Tracker · Nasıl çalışıyor? (mülakat notu)

**React 19 + TypeScript + Vite + Tailwind CSS · TanStack Query · Zustand · Recharts · CoinGecko API**

## Ne yapar?
Elindeki coinleri (adet + alış fiyatı) girersin; uygulama CoinGecko'dan canlı fiyatı çekip toplam değeri, kâr/zararı, son 24 saatteki değişimi, dağılım pastasını ve portföyün son 7 günlük grafiğini gösterir. Fiyatlar dakikada bir yenilenir. Veriler tarayıcıda kalır (localStorage), sunucu yok, API anahtarı yok.

## Dosyalar
| Dosya | Ne işe yarar |
|---|---|
| `src/lib/portfolio.ts` | Asıl hesap: alışları birleştirme (ağırlıklı ortalama), kur çevirme, satır/toplam hesabı, 7 günlük geçmiş, sıralama, dışarıdan gelen veriyi doğrulama. React'ten bağımsız. |
| `src/lib/coingecko.ts` | API istemcisi: fiyatlar, arama, döviz kurları; 429 hatasını "limit doldu" mesajına çevirir |
| `src/lib/format.ts` | Para ve yüzde biçimi (`Intl.NumberFormat`) |
| `src/store/usePortfolio.ts` | Zustand deposu: coinler, para birimi, tema, silmeyi geri alma; localStorage'a kayıt |
| `src/hooks/useMarketData.ts` | TanStack Query kancaları: `useMarkets` (dakikada bir), `useRates`, `useCoinSearch` (gecikmeli arama) |
| `src/components/*` | Özet kartları, 7 gün grafiği, dağılım pastası, coin tablosu, ekle/düzenle penceresi, mini trend çizgisi |
| `src/*.test.ts(x)` | 41 test (Vitest + React Testing Library), sahte CoinGecko ile |

## Öne çıkan teknik kararlar
1. **İki tür durum, iki araç.** Kullanıcının girdiği şeyler (coinler, para birimi, tema) *istemci durumu*: küçük bir Zustand deposunda, `persist` ile kalıcı. Fiyatlar *sunucu durumu*: önbellek, yenileme, tekrar deneme, iptal işini TanStack Query yapıyor. API verisini depoya kopyalamıyorum; böylece iki kopya birbirinden kopmuyor.
2. **Hesaplar saf fonksiyon.** `buildRows` ve `totals` coinleri ve piyasa verisini alıp sayı döndürüyor; React olmadan test ediliyor. Aynı coini ikinci kez alınca adetler toplanıyor, maliyet ağırlıklı ortalama oluyor. Alış TL ile girilip ekranda USD seçilirse maliyet canlı kurla çevriliyor, kâr/zarar yanlış çıkmıyor.
3. **Ücretsiz API'ye saygı.** Tüm coinler için dakikada tek istek (id'ler sıralı, önbellek anahtarı sabit), kurlar 10 dakikada bir, arama 350 ms gecikmeli ve eski istek `AbortSignal` ile iptal. 7 günlük grafik için ayrı istek yok: fiyat isteği zaten saatlik "sparkline" döndürüyor, onları adetle çarpıp topluyorum. Limit dolarsa hata şeridi çıkıyor ama son fiyatlar ekranda kalıyor.
4. **Grafikler ayrı parça.** Recharts en ağır kütüphane; `React.lazy` ile ayrı dosyaya böldüm, rakamlar önce görünüyor.

## Mülakatta sorabilecekleri
- **"Neden Redux değil de Zustand + TanStack Query?"** Bu uygulamadaki durumun çoğu sunucudan gelen fiyat. Onu Redux'ta elle tutmak; yükleniyor/hata/yenileme/önbellek kodunu kendim yazmak demek. TanStack Query bunları hazır veriyor. Geriye kalan küçük istemci durumu için Zustand yeterli: tek dosya, sağlayıcı (provider) gerekmiyor, `persist` hazır.
- **"`useEffect` içinde fetch yapsan ne olurdu?"** Yarış durumu (eski cevap yenisinin üstüne yazar), iptal, önbellek, odakta yenileme ve tekrar denemeyi elle yazmam gerekirdi; StrictMode'da efekt iki kez çalışır. TanStack Query sorgu anahtarına göre tekilleştiriyor ve `signal` ile eski isteği iptal ediyor.
- **"Gereksiz render'ı nasıl önlüyorsun?"** Zustand'da bileşenler sadece seçtikleri parçaya abone oluyor (`usePortfolio((s) => s.theme)`). Para birimi değişince `keepPreviousData` eski fiyatları gösterirken yenisini çekiyor, ekran boşalmıyor.
- **"Neyi test ettin?"** Saf hesaplar (birleştirme, kur, toplamlar, 7 gün hizalama, bozuk dosya), API istemcisi (doğru adres, 429 mesajı, ağ hatası) ve kullanıcı akışları (demo yükle, arayıp coin ekle, klavyeyle seç, düzenle, sil/geri al, para birimi değiştir, hata şeridi). `fetch` sahte; testler internete bağlı değil.
