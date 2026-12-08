# Pathfinder Lab · Nasıl çalışıyor?

## Ne yapar?
Izgara üzerinde duvar ve "ağır" hücreler (geçişi 5 kat pahalı) çizip başlangıçtan hedefe yolu A*, Dijkstra, BFS ve Greedy algoritmalarıyla arar. Arama hücre hücre animasyonla gösterilir; "Compare" dört algoritmayı aynı tahtada yarıştırır (kaç hücre gezdi, yol kaç adım, maliyeti ne). Tahta link olarak paylaşılabilir ve tarayıcıda kalır.

## Dosyalar ne işe yarar?
- `src/lib/grid.ts`: tahta modeli. Hücreler `Uint8Array` (0 boş, 1 duvar, 2 ağır). Komşular ve adım maliyeti burada.
- `src/lib/heap.ts`: öncelik kuyruğu (ikili yığın). Dijkstra/A* bunun üzerine kurulu.
- `src/lib/algorithms.ts`: BFS ayrı; Dijkstra, A* ve Greedy tek bir döngü, sadece sıralama ölçütü farklı (`g`, `g+h`, `h`).
- `src/lib/maze.ts`: tohumlu rastgele sayı üreteci, labirent (randomized DFS) ve rastgele duvar.
- `src/lib/share.ts`: tahtayı kısa bir metne çevirir (`v1.23x41.…35e3w…`), link ve kayıt için.
- `src/lib/draw.ts`: Canvas'a bir kareyi çizer.
- `src/lib/store.ts`: Zustand deposu: tahta, ayarlar, animasyon durumu, localStorage.
- `src/hooks/useAnimation.ts`: `requestAnimationFrame` döngüsü.
- `src/components/*`: tahta (fare + klavye), kontrol paneli, sonuç çubuğu, karşılaştırma tablosu.

## En ilginç teknik kararlar
1. **Arama bir kere hesaplanır, animasyon sadece tekrar oynatır.** Algoritma ziyaret sırasını ve yolu döndürür; animasyon bir sayaç ilerletir. Algoritmalar saf fonksiyon kalır, test etmek kolay; duraklat / adım / bitir de bedavaya gelir.
2. **Canvas kullandım, DOM değil.** Büyük tahta 2.135 hücre; her karede bu kadar React elemanını yeniden çizmek yerine tek canvas'a boyamak çok daha hızlı. Ekran okuyucu için ayrı bir canlı bölge imleçteki hücreyi okur.
3. **A*'ın doğruluğunu testle kanıtladım.** Sezgisel (Manhattan / octile) gerçek maliyeti hiç aşmadığı için A* en ucuz yolu bulur; test 80 rastgele tahtada A* maliyetinin Dijkstra ile aynı olduğunu kontrol ediyor.

## Mülakatta sorabilecekleri
**S: A* ile Dijkstra arasındaki fark ne?**
C: İkisi de öncelik kuyruğu kullanır. Dijkstra sadece başlangıçtan gelinen maliyete (`g`) bakar, her yöne yayılır. A* buna hedefe kalan tahmini (`h`) ekler, hedefe doğru gider ve daha az hücre gezer. Tahmin gerçek maliyeti aşmadığı sürece ikisi de en ucuz yolu bulur.

**S: BFS neden ağır hücrelerde yanlış yol buluyor?**
C: BFS her adımı eşit sayar; en az adımlı yolu bulur ama maliyeti bilmez. Ağırlık varsa Dijkstra veya A* gerekir. Uygulamada "Compare" bunu sayılarla gösteriyor.

**S (React): Animasyonda her kare React'i yeniden render ediyor mu, performans sorunu olmuyor mu?**
C: Zustand'da her bileşen sadece ihtiyaç duyduğu parçayı seçiyor (`useLab(s => s.frame)`), böylece kontrol paneli gibi parçalar her karede render olmuyor. Çizim `useEffect` içinde canvas'a yapılıyor, DOM'da binlerce eleman yok. `requestAnimationFrame` ekran yenilemesiyle senkron çalışır ve sekme arka plandayken durur.

**S (React): Neden Zustand, neden Context değil?**
C: Context değeri değişince onu kullanan herkes render olur; animasyonda bu saniyede 60 kez demek. Zustand seçici (selector) ile sadece değişen parçayı dinleyen bileşeni günceller, ayrıca store'u React dışından (`useLab.getState()`) animasyon döngüsünde ve testlerde kullanmak kolay.
