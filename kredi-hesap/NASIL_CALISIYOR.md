# Loan & Mortgage Calculator · Nasıl çalışıyor?

## Ne yapar?
Sabit faizli bir kredinin aylık taksitini, toplam faizini ve bitiş tarihini hesaplar; ay ay ödeme planını (amortisman tablosu) gösterir. Aylık ek ödeme ve tek seferlik ara ödemelerle ne kadar faiz ve kaç ay kazanıldığını hesaplar. İki mod var: "erken bitir" (taksit aynı, süre kısalır) ve "taksiti düşür" (bitiş tarihi aynı, taksit yeniden hesaplanır). Faiz ±%1 değişirse taksit tablosu, senaryo kaydetme/karşılaştırma, paylaşım linki, CSV, koyu tema var.

## Dosyalar
- `lib/loan.ts`: Asıl matematik. Annüite formülü `P·i / (1 − (1+i)^−n)`, `amortize()` ay ay döngü, yıllara gruplama, CSV.
- `lib/state.ts`: Varsayılan değerler, `parseState()` (localStorage ve URL'den gelen her şeyi doğrular), paylaşım linki.
- `lib/chart.ts`: Grafik noktaları, ölçekler, SVG path, "güzel" eksen değerleri.
- `components/loan-form`: Tipli Reactive Form; sadece geçerli olduğunda `LoanState` yayınlar.
- `components/balance-chart`, `schedule-table`, `scenarios`: Görsel bileşenler.
- `app.ts`: Tek `state` sinyali; tüm sonuçlar `computed()` ile türetilir.

## İlginç teknik kararlar
1. **Her ay kuruşa yuvarlama.** Gerçek banka ekstresi gibi faiz her ay kuruşa yuvarlanıyor; son taksit kalan küsuratı alıyor, böylece bakiye tam 0'da bitiyor. Testler anaparanın toplamının tam 200.000 olduğunu kontrol ediyor.
2. **Matematik framework'ten bağımsız.** `lib/` içindeki saf fonksiyonlar Angular bilmiyor; ders kitabı değerleriyle (200.000 $, %6, 30 yıl → 1.199,10 $) test ediliyor. Kapalı formülle de doğruladım: ayda 200 $ ek ödeme süreyi 252 aya indiriyor.
3. **Form tek yazıcı, geri kalan computed.** Form geçersizken sonuçlar son geçerli krediyi göstermeye devam ediyor (sarı uyarıyla); ekran boşalmıyor. Zoneless olduğu için değişiklik algılama sadece sinyaller değişince çalışıyor.

## Bu soruyu sorarlarsa
- **"Signals ile `computed()` neden burada iyi?"** `base`, `plan`, `savings`, `sensitivity` hepsi `state` sinyalinden türüyor. `computed` tembel ve önbellekli: sadece bağımlılığı değişince yeniden hesaplanıyor, aynı değeri okuyan üç bileşen için tek hesap yapılıyor. Zoneless modda da Angular neyin değiştiğini sinyallerden biliyor.
- **"Reactive Forms'ta çapraz alan doğrulamayı nasıl yaptın?"** Grup seviyesinde bir `ValidatorFn` (`withinTerm`): ara ödeme ayı ve ek ödemenin başlangıç ayı vade içinde olmalı. Vade değişince tüm grup yeniden doğrulanıyor. Hatalar `aria-describedby` ile alana bağlı.
- **"Kullanıcı URL'yi elle bozarsa ne olur?"** `fromHash()` → `parseState()` her alanı sınır, tip ve tam sayı kontrolünden geçiriyor; geçersizse `null` dönüyor, uygulama son kaydedilen krediyi açıp "link geçersizdi" diyor. Aynı doğrulama localStorage için de var.
