# SortLab nasıl çalışıyor? (mülakat notu)

## Ne yapar?
Altı sıralama algoritmasını (bubble, selection, insertion, merge, quick, heap) adım adım gösteren bir görselleştirici. Her adımda hangi çubukların karşılaştırıldığı/yer değiştirdiği renkle, çalışan sözde kod satırı sarıyla gösterilir; karşılaştırma, swap ve yazma sayaçları canlı artar. İleri, **geri** ve kaydırma çubuğuyla istenen adıma gidilir. "Race" modunda seçilen algoritmalar aynı dizi üzerinde aynı saatle yarışır ve sonuç tablosu çıkar.

## Dosyalar
- `src/lib/algorithms.ts`: algoritmalar generator fonksiyon (`function*`) olarak; her biri karşılaştırma, swap, yazma adımlarını `yield` eder. Yanında sözde kod ve karmaşıklık bilgisi.
- `src/lib/trace.ts`: `record()` generator'ı çalıştırır, her adımın anlık görüntüsünü (frame) saklar; çubuk rengini hesaplayan `barState()`.
- `src/lib/input.ts`: tohumlu rastgele sayı üreteci (mulberry32), dizi tipleri, elle girilen sayıların doğrulaması.
- `src/lib/settings.ts`: ayarlar ↔ URL hash, localStorage.
- `src/hooks.ts`: `usePlayback` (oynatıcı), klavye kısayolları, tema.
- `src/components/`: `SingleView`, `RaceView`, `Bars`, `Transport`, `SettingsPanel`.

## En ilginç teknik kararlar
1. **Algoritma ile animasyonu ayırmak için generator.** Sıralama kodu normal bir sıralama gibi okunuyor; sadece her işlemde `yield { kind: 'swap', i, j, line }` diyor. Algoritma "ne yaptığını" söylüyor, nasıl çizileceğini bilmiyor. Yeni bir algoritma eklemek tek bir generator yazmak demek.
2. **Her adımın anlık görüntüsünü saklamak.** Adımları önceden kaydedip her biri için dizinin kopyasını (`Uint16Array`) tutuyorum. Böylece geri adım ve kaydırma, ileri adım kadar ucuz; oynatıcı sadece `frames[index]` okuyor. 100 elemanlık en kötü durum ~10 bin adım, birkaç MB; bunun için kabul edilebilir bir bellek/sadelik takası. Testler, kaydedilen adımlar tekrar oynatıldığında dizinin sıralı bittiğini kontrol ediyor: bu, hiçbir swap'in "gizlice" yapılmadığını kanıtlıyor.
3. **Yarışta adil saat.** Bütün algoritmalar aynı tohumlu dizide, tek bir sayaçla ilerliyor; bir tik = bir kayıtlı adım. Bu, Big-O'nun tek başına kazananı belirlemediğini gösteriyor: neredeyse sıralı veride O(n²) insertion sort birinci, son elemanı pivot alan quick sort sonuncu oluyor.

## Bu soruyu sorarlarsa
- **"Neden async/setTimeout ile algoritmanın içinde beklemedin?"** O yöntemde geri gitmek mümkün değil ve algoritma kodu animasyon koduyla karışıyor. Generator + kayıt ile algoritma saf kalıyor, test edilebiliyor ve geri sarma bedava geliyor.
- **"Quick sort neden sıralı veride yavaş?"** Son elemanı pivot seçiyorum; sıralı dizide pivot hep en büyük oluyor, bölme 0 ve n−1 olarak ayrılıyor, karşılaştırma sayısı n(n−1)/2'ye çıkıyor. Testte bunu kanıtlıyorum. Gerçek kütüphaneler rastgele ya da üçün ortancası pivot ve küçük parçalarda insertion sort kullanır.
- **"1000 adım/sn'de React her adımı render ederse yavaşlamaz mı?" (React sorusu)** `usePlayback` ~60 fps'lik bir interval ile çalışıyor ve yüksek hızda bir tikte birden çok adım ilerliyor; yani saniyede en fazla ~60 render. Çubuk bileşeni `memo` ile sarılı, kayıt `useMemo` ile sadece dizi ya da algoritma değişince yeniden hesaplanıyor.
- **"Algoritma değişince oynatıcıyı nasıl sıfırladın?" (React sorusu)** Görünüm bileşenine `key={algoritma|dizi}` veriyorum; key değişince React bileşeni baştan kuruyor ve state (adım indeksi, oynatma) kendiliğinden sıfırlanıyor. useEffect ile elle sıfırlamaktan daha az hata riskli.
