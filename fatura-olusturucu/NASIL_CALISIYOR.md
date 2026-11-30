# Invoice Generator · Nasıl çalışıyor? (mülakat notu)

## Ne yapar?
Tarayıcıda fatura hazırlar: kalemler (adet, birim fiyat, KDV oranı), yüzde ya da tutar indirim, kargo, canlı önizleme ve "PDF olarak kaydet". Faturalar tarayıcıda (localStorage) saklanır; arama, kopyalama, geri alınabilir silme ve otomatik numara (INV-2026-0001) vardır.

## Dosyalar
- `src/app/lib/invoice.ts`: tipler ve saf hesaplar (ara toplam, indirim, oranlara göre KDV, numara, tarih). Angular'dan bağımsız, doğrudan test edilir.
- `src/app/lib/storage.ts`: localStorage okuma/yazma; okunan veri alan alan doğrulanır.
- `src/app/invoice-store.ts`: signals ile durum servisi (faturalar, taslak, tema).
- `src/app/components/invoice-form.*`: Reactive Forms + FormArray ile dinamik kalem satırları, logo yükleme.
- `src/app/components/invoice-preview.ts`: kâğıt görünümlü fatura; yazdırılan tek kısım.
- `src/app/components/invoice-list.ts`: kayıtlı faturalar, arama, ödenmemiş toplam.
- `src/app/app.ts`: araç çubuğu, Ctrl+S, bildirim ve "geri al".

## En ilginç 3 teknik karar
1. **İndirim vergiden önce ve oranlara orantılı dağıtılır.** Sabit indirim her satıra payı kadar düşer, KDV indirimli tutardan hesaplanır. Gerçek KDV faturası böyle çalışır; kuruş hatası olmasın diye her adımda `round2` var.
2. **Form → signal → computed.** Form her değişiklikte değerini yayar, uygulama bunu bir `signal`'de tutar, önizleme toplamları `computed()` ile türetir. Zoneless + OnPush, yani sadece değişen yer yeniden çizilir.
3. **PDF için kütüphane yok.** Tailwind `print:` sınıfları editörü gizler, `@page` A4 kenar boşluğunu ayarlar; tarayıcının "PDF olarak kaydet"i seçilebilir metinli temiz bir belge verir. Paket boyutu küçük kalır.

## Bu soruyu sorarlarsa
- **"Signals ile RxJS arasındaki fark ne, ikisini nerede kullandın?"** Signals senkron durum için: bir değer ve ondan türeyenler (`computed`). RxJS zamana yayılan olaylar için: formun `valueChanges` akışı. Akışı `takeUntilDestroyed` ile dinleyip sonucu signal'e yazdım; ikisinin köprüsü bu.
- **"Zoneless change detection ne demek?"** Zone.js her async olaydan sonra tüm ağacı kontrol ettirirdi. Zoneless'ta Angular sadece bir signal değiştiğinde ya da şablonda bir olay olduğunda o bileşeni işaretler. Daha az iş, daha öngörülebilir render.
- **"FormArray'i neden kullandın, nasıl doğruladın?"** Satır sayısı değişken olduğu için. Her satır kendi tipli `FormGroup`'u; adet > 0, fiyat ≥ 0, KDV 0-100. Ayrıca form seviyesinde "vade tarihi düzenleme tarihinden önce olamaz" çapraz alan doğrulayıcısı var.
