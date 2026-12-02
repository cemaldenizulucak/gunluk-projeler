# Analytics Admin Dashboard · Nasıl çalışıyor?

## Ne yapar?
Örnek bir SaaS mağazasının satış paneli. Üstte 4 KPI kartı (gelir, sipariş, ortalama sepet, iade oranı) ve her birinde bir önceki eşit döneme göre % değişim var. Altında gelir grafiği (önceki dönem kesikli çizgi), bölge pastası, kanal ve ürün çubukları, en altta aranabilir, sıralanabilir, sayfalanan sipariş tablosu ve CSV dışa aktarma. Dönem, bölge ve kanal filtresi her şeyi aynı anda günceller; filtre ve tema tarayıcıda saklanır.

## Dosyalar
- `lib/data.ts`: tohumlu (seed) rastgele sayı üreteci ve 2 yıllık sipariş verisi. Aynı tohum, her ziyarette aynı veri demek; testler de bu yüzden kararlı.
- `lib/metrics.ts`: tüm hesaplar saf fonksiyon: dönem sınırları, KPI, % değişim, günlük/haftalık/aylık seri, gruplama, arama, sıralama, sayfalama, CSV.
- `dashboard-store.ts`: filtreler `signal`, geri kalan her şey `computed`. `effect` ile filtre ve tema localStorage'a yazılır.
- `components/`: KPI kartı, SVG çizgi grafik, SVG halka grafik, çubuk liste, sipariş tablosu.

## En ilginç teknik kararlar
1. **Grafik kütüphanesi yok, SVG elle yazıldı.** Paket küçük kaldı (~50 kB sıkıştırılmış), tema Tailwind sınıflarıyla değişiyor ve grafik klavyeyle okunabiliyor (← → Home End). Halka grafikte çevresi 100 olan bir daire kullandım; böylece `stroke-dasharray` doğrudan yüzde oluyor.
2. **Tek kaynak, türetilmiş durum.** Sadece 3 yazılabilir signal var; KPI'lar, seriler, gruplar `computed`. Bir filtre değişince yalnızca ona bağlı hesaplar yeniden çalışır, elle senkronize edilecek durum yok.
3. **`linkedSignal` ile sayfa sıfırlama.** Arama, durum filtresi veya sıralama değişince sayfa otomatik 1'e döner; bunu `effect` içinde signal yazarak değil, Angular'ın bu iş için yaptığı `linkedSignal` ile çözdüm.

## Mülakatta sorulabilecekler
**S: `computed` ile `effect` farkı ne, neden ikisini de kullandın?**
C: `computed` saf ve tembel bir türetilmiş değerdir, okunduğunda ve bağımlılığı değiştiyse hesaplanır. `effect` dış dünyaya yan etki içindir. Ben hesapların hepsini `computed` yaptım, `effect`'i sadece localStorage'a yazmak ve `<html>`'e `dark` sınıfı eklemek için kullandım.

**S: Zoneless ve OnPush ne kazandırıyor?**
C: Zone.js her async olaydan sonra tüm ağacı kontrol eder. Zoneless modda Angular, şablonda okunan bir signal değişince sadece ilgili bileşeni işaretler. Daha az iş, daha küçük paket ve daha öngörülebilir render.

**S: "Önceki döneme göre %" nasıl hesaplanıyor, kenar durumlar?**
C: Mevcut dönem son N gün, önceki dönem hemen ondan önceki N gün. Önceki değer 0 ise bölme yapılmaz, rozet "new" yazar; ikisi de 0 ise %0. İade oranında artış kötü olduğu için renk ters çevriliyor.
