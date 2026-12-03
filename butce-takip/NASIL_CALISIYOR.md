# Centwise · Nasıl çalışıyor? (mülakat notu)

**Ne yapar:** Gelir/gider kaydı tutan bütçe uygulaması. Ay ay gelir, gider, net ve tasarruf oranını gösterir; kategori bazlı aylık bütçe koyar, aşınca uyarır; harcama dağılımı (donut) ve son 6 ay gelir/gider grafiği çizer; listeyi filtreleyip CSV indirir. Her şey tarayıcıda (localStorage) saklanır.

## Dosyalar
- `src/app/lib/ledger.ts`: Angular'dan bağımsız saf fonksiyonlar (tutar ayrıştırma, toplamlar, bütçe durumu, aylık seri, filtre, CSV, kayıt doğrulama, örnek veri).
- `src/app/store.ts`: `LedgerStore`; signal'ler, `computed` türetilmiş değerler ve localStorage'a yazan `effect`'ler.
- `src/app/components/tx-form.ts`: Reactive Forms ile ekleme/düzenleme formu ve özel doğrulayıcılar.
- `tx-list.ts`, `budget-list.ts`, `donut-chart.ts`, `month-bars.ts`: liste, bütçe çubukları, SVG grafikler.
- `app.spec.ts` ve `lib/ledger.spec.ts`: 21 test (mantık + kullanıcı akışları).

## En ilginç teknik kararlar
1. **Para tam sayı kuruş olarak tutuluyor.** JavaScript'te `0.1 + 0.2 !== 0.3`. Tutarı girişte `parseAmount` ile kuruşa çeviriyorum (12.50 → 1250), toplamları tam sayıyla yapıyorum, sadece ekranda biçimlendiriyorum.
2. **Tek store, türetilmiş durum.** Ham veri (işlemler, bütçeler, seçili ay) signal; geri kalan her şey `computed`. Ayrı ayrı güncellenmesi gereken kopya durum yok, tutarsızlık da olamıyor.
3. **Güvenli kayıt ve CSV.** localStorage'dan okunan her satır doğrulanıyor, bozuk olanlar atılıyor (uygulama çökmez). CSV'de `=`, `+`, `-`, `@` ile başlayan metinler tırnaklanıyor; Excel'in bunları formül olarak çalıştırmasını engelliyor (CSV injection).

## Bu soruyu sorarlarsa
- **"Signal ile RxJS Observable farkı ne, neden signal?"** Signal her an okunabilen senkron bir değer; Angular hangi şablonun hangi signal'i okuduğunu bilip sadece onu günceller (zoneless). Observable zaman içindeki olay akışı için (HTTP, debounce) daha uygun. Burada durum yönetimi olduğu için signal seçtim.
- **"Reactive Forms ile template-driven form farkı?"** Reactive Forms'ta form modeli TypeScript'te (`FormBuilder.nonNullable.group`), tip güvenli ve test edilebilir; özel doğrulayıcıları (tutar, gelecek tarih) saf fonksiyon olarak yazdım. Template-driven'da model şablonda, büyük formda kontrolü zorlaşır.
- **"Ondalıklı para hesabını nasıl yaptın?"** Kuruş cinsinden tam sayı; parse aşamasında en fazla 2 ondalık kabul ediliyor, gösterimde `Intl.NumberFormat` ile para birimine göre biçimlendiriliyor.
