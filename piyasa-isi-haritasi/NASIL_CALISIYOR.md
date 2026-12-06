# Heatfield · Nasıl çalışıyor? (mülakat notu)

## Ne yapar?
CoinGecko'dan ilk 100 coini çeker ve bir "kutu haritası" (treemap) çizer. Kutunun büyüklüğü 24 saatlik işlem hacmini ya da piyasa değerini, rengi 1 saat / 24 saat / 7 günlük fiyat değişimini gösterir (kırmızı düşüş, yeşil yükseliş). Üstte piyasanın genel yönü (piyasa değeriyle ağırlıklı ortalama), kaç coinin yükselip düştüğü, en çok kazanan ve kaybeden var. Kutuya tıklayınca (ya da klavyeyle Enter) coin detay paneli açılır.

## Dosyalar
- `src/lib/coingecko.ts`: API çağrısı, gelen verinin doğrulanması, 429 (istek sınırı) ve ağ hatalarının anlaşılır mesaja çevrilmesi, son iyi verinin `localStorage`'a kaydı.
- `src/lib/market.ts`: işin beyni, hepsi saf fonksiyon: stablecoin filtresi, D3 treemap yerleşimi, renk ölçeği, özet istatistikler, ok tuşlarıyla komşu kutuyu bulma.
- `src/hooks/useMarkets.ts`: TanStack Query ile dakikada bir yenileme; önbellekteki veri `initialData` olarak verilir.
- `src/components/Heatmap.tsx`: kutuları `<button>` olarak çizer, roving tabindex ile klavye gezintisi.
- `src/App.tsx`: ayarlar → veri → yerleşim → görünüm akışını bağlar.

## İlginç teknik kararlar
1. **D3 hesaplar, React çizer.** D3'ü sadece dikdörtgenlerin koordinatlarını hesaplamak için kullandım (`d3-hierarchy`). DOM'u React yönetiyor, her kutu gerçek bir buton. Böylece iki kütüphane aynı DOM için kavga etmiyor; erişilebilirlik (odak, ekran okuyucu etiketi) de kendiliğinden geliyor.
2. **Treemap'te klavye gezintisi.** Kutular ızgara değil, farklı boyutlarda. Bu yüzden "sağ ok" için bir geometri fonksiyonu yazdım: o yönde kenarın ötesindeki en yakın kutuyu seçiyor, tam karşıda olanı çaprazdakine tercih ediyor. Testte her kutunun ok tuşlarıyla ulaşılabilir olduğunu da kontrol ediyorum.
3. **Önce eski veri, sonra yenisi.** Son başarılı cevap gerçek zaman damgasıyla `initialData` olarak veriliyor. Sayfa anında dolu açılıyor; API sınırına takılırsa ya da internet yoksa harita kaybolmuyor, sadece "güncellenemedi" uyarısı çıkıyor.

## Mülakatta sorulabilecekler
**S: `useMemo`'yu nerede ve neden kullandın?**
C: Treemap yerleşimi 100 kutu için her render'da hesaplanmasın diye. Bağımlılıkları coin listesi, ölçüt ve kutu boyutu; arama yazarken ya da panel açılırken yerleşim tekrar hesaplanmıyor.

**S: TanStack Query sana ne kazandırdı, `useEffect` + `fetch` ile yapsan ne olurdu?**
C: Önbellek, periyodik yenileme, tekrar deneme, sekmeye dönünce yenileme ve yükleniyor/hata durumları hazır geliyor. `useEffect` ile yarış durumlarını (para birimi değişince eski isteğin geç gelmesi) ve iptali elle yönetmem gerekirdi; burada `signal` ile istek iptal ediliyor ve sorgu anahtarı para birimine göre ayrı.

**S: Roving tabindex nedir?**
C: Bir grup içinde sadece bir öğenin `tabIndex=0` olması, diğerlerinin `-1`. Tab tuşu haritaya bir kez girer, içeride ok tuşlarıyla gezilir. 100 kutuyu tek tek Tab'la geçmek zorunda kalmazsın.
