# PaletteLab nasıl çalışıyor? (mülakat notu)

## Ne yapar?
Boşluk tuşuyla uyumlu renk paletleri üretir. Beğendiğin rengi kilitlersin, kalanlar ona uyacak şekilde yenilenir. Her yazı/arka plan çiftinin WCAG kontrast oranını gösterir, renk körlüğü türlerine göre önizleme yapar, paleti CSS değişkeni, Tailwind v4 `@theme`, SCSS veya JSON olarak kopyalar. Paletler tarayıcıda saklanır ve URL ile paylaşılır.

## Dosyalar
- `src/lib/color.ts`: renk matematiği. Hex ayrıştırma, sRGB ↔ OKLab ↔ OKLCH dönüşümü, sRGB dışına taşan rengi doygunluğunu azaltarak içeri alma, WCAG bağıl parlaklık ve kontrast oranı.
- `src/lib/generate.ts`: tohumlu rastgele sayı üreteci (mulberry32), uyum kuralları (analog, tamamlayıcı, üçlü…), palet üretimi, ton skalası.
- `src/lib/palette.ts`: saf reducer. Her değişiklik bir aksiyon; önceki palet geçmiş yığınına konur, geri al/yinele buradan gelir.
- `src/lib/cvd.ts`: renk körlüğü simülasyonu (Machado 2009 matrisleri, doğrusal RGB'de).
- `src/lib/names.ts`, `export.ts`, `storage.ts`: renk adı, dışa aktarma biçimleri, localStorage doğrulama ve URL hash.
- `src/components/`: Swatch (renk sütunu), ContrastGrid, DetailPanel, ExportPanel, SavedPanel.
- `src/hooks.ts`: tema, bildirim (toast), klavye kısayolları, pano kopyalama.

## En ilginç teknik kararlar
1. **OKLCH'de üretim.** RGB'de rastgele renk seçmek çamurlu paletler verir, çünkü RGB'deki mesafe gözün gördüğü fark değildir. OKLCH algısal olarak düzgün bir uzay: açıklık adımları göze eşit görünür. Renkleri orada üretip sRGB'ye çeviriyorum; sRGB'ye sığmayan rengi kırpmak yerine açıklık ve tonu koruyup doygunluğu ikili aramayla azaltıyorum (CSS Color 4'ün yaptığı gibi).
2. **Rastgeleliği dışarıdan vermek.** `generatePalette(slots, harmony, rng)` rastgele fonksiyonu parametre olarak alıyor. Uygulama `Math.random` veriyor, testler tohumlu `mulberry32` veriyor; böylece testler her seferinde aynı sonucu alıyor.
3. **WCAG'yi doğru uygulamak.** Seviye yuvarlanmamış orana göre belirleniyor ve ekranda oran aşağı yuvarlanıyor; 4.499 olan bir çift asla "4.50 · AA" görünmüyor.

## Bu soruyu sorarlarsa
- **"Neden useState yerine useReducer?"** Palete yapılan her işlem (üret, düzenle, taşı, sil) tek bir saf fonksiyondan geçiyor. Geri al/yinele için sadece önceki durumu yığına koymak yetiyor ve reducer React'siz test edilebiliyor. Kilitleme bilerek geçmişe yazılmıyor, çünkü geri almak istenen bir düzenleme değil.
- **"React bu sayfayı ne zaman yeniden çizer, gereksiz render nasıl önlenir?"** Durum değişince bileşen ve altındakiler yeniden render olur. Kontrast tablosu gibi pahalı hesaplar `useMemo` ile sadece renkler değişince yapılıyor. Kısayol hook'u en güncel fonksiyonları bir `ref`'te tutuyor; böylece event listener her render'da kaldırılıp eklenmiyor.
- **"Kontrast oranı nasıl hesaplanır?"** Her rengin sRGB kanalları doğrusala çevrilir, bağıl parlaklık L = 0.2126 R + 0.7152 G + 0.0722 B bulunur, oran (açık + 0.05) / (koyu + 0.05). Normal metin için AA 4.5, AAA 7, büyük metin için 3.
