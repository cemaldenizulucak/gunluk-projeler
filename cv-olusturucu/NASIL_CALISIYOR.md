# Folio · Nasıl çalışıyor? (mülakat notu)

**Ne yapar:** CV oluşturucu. Soldaki formu doldurdukça sağda CV canlı güncellenir; 3 şablon (Classic, Modern, Compact) ve 5 vurgu rengi var. "Download PDF" tarayıcının yazdırma penceresini açar, özel print CSS sayesinde sadece A4 sayfa çıkar. "Resume strength" kartı eksikleri (ölçülebilir sonuç, özet uzunluğu, beceri sayısı…) gösterir. Her şey tarayıcıda (localStorage) saklanır; JSON olarak dışa/içe aktarılabilir.

## Dosyalar
- `src/app/lib/resume.ts`: Angular'dan bağımsız saf fonksiyonlar (tipler, örnek CV, tarih aralığı, madde ayırma, JSON içe/dışa aktarma ve doğrulama, güç puanı).
- `src/app/resume-form.ts`: tipli form modeli (`FormGroup<{...}>`, `FormArray`), doğrulayıcılar, Resume ⇄ form dönüşümü.
- `src/app/components/resume-editor.ts`: form ekranı; deneyim/eğitim ekleme, silme, yukarı/aşağı taşıma.
- `src/app/components/resume-preview.ts`: yazdırılan sayfa; `@switch` ile 3 şablon, ortak parçalar `ng-template` ile.
- `src/app/components/strength-card.ts`: puan çubuğu ve kontrol listesi.
- `src/app/app.ts`: araç çubuğu, şablon/renk seçimi, sekmeler, bildirim (toast), otomatik kayıt.
- `app.spec.ts` ve `lib/resume.spec.ts`: 22 test.

## En ilginç teknik kararlar
1. **Tek doğruluk kaynağı form.** Ayrı bir store tutmadım; `form.valueChanges`'ı `toSignal` ile signal'e çevirip düz bir `Resume` nesnesine dönüştürüyorum. Önizleme, puan, dosya adı `computed`; kayıt `effect`. Böylece form ile önizleme hiç ayrışamaz.
2. **Tipli Reactive Forms + grup doğrulayıcısı.** `NonNullableFormBuilder` ile her kontrol `FormControl<string>`; `any` yok. "Bitiş tarihi başlangıçtan önce" kontrolü tek alana değil gruba yazıldı, çünkü iki alanı birlikte karşılaştırıyor ve "Hâlâ çalışıyorum" işaretliyse devre dışı kalıyor.
3. **Güvenli içe aktarma ve yazdırma.** Dışarıdan gelen JSON `normalizeResume`'dan geçiyor: bilinmeyen alanlar atılıyor, yanlış tipler boşaltılıyor, liste boyları sınırlanıyor. PDF için kütüphane yerine print CSS (`@page { size: A4 }`) kullandım: metin seçilebilir kalıyor ve paket küçük (~68 KB).

## Bu soruyu sorarlarsa
- **"FormArray'de sıralama değiştirince ne oluyor?"** Aynı `FormGroup`'u çıkarıp yeni yerine ekliyorum (`removeAt` + `insert`), yeniden oluşturmuyorum; böylece dokunulmuş/hatalı durumu korunuyor. Sonra `afterNextRender` ile klavye odağını taşınan öğeye veriyorum (erişilebilirlik).
- **"Signals ile change detection nasıl çalışıyor, neden zoneless?"** Şablon hangi signal'i okuyorsa Angular onu biliyor; signal değişince sadece ilgili bileşen yeniden çiziliyor. Zone.js her olaydan sonra tüm ağacı kontrol ederdi; zoneless'ta buna gerek yok, uygulama daha hafif ve öngörülebilir.
- **"`computed` ile `effect` farkı?"** `computed` bir değer türetir ve saf olmalı (önizleme verisi, puan). `effect` dış dünyaya yan etki yapar (localStorage'a yazmak, `dark` sınıfını html'e eklemek). Değer türetmek için effect kullanmak gereksiz yeniden çizim ve döngü riski demek.
