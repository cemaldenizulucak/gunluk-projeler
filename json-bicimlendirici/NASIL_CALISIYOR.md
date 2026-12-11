# JSON Lens · Nasıl çalışıyor? (mülakat notu)

## Ne yapar?
JSON yapıştırırsın / dosya açarsın. Hatalıysa hangi satır ve sütunda, neden hatalı olduğunu söyler ve imleci oraya götürür. "Neredeyse JSON" (yorum, sondaki virgül, tek tırnak, tırnaksız anahtar, Python'un True/None'ı) ise tek tıkla onarır. Geçerliyse ağaç görünümünde gezersin, ararsın, herhangi bir düğümün yolunu (`$.menu[0]["vegan option"]`) kopyalarsın; güzelleştirir/küçültürsün. 10.000 kayıtlık dosyada bile akıcıdır.

## Dosyalar
- `src/app/lib/parse.ts` – Kendi yazdığım JSON ayrıştırıcı (recursive descent). Her hataya satır, sütun ve insan diliyle mesaj verir. Tekrarlanan anahtarları da yoluyla listeler.
- `src/app/lib/repair.ts` – Metni soldan sağa tek geçişte tarayıp yalnızca token düzeyindeki hataları düzeltir, yaptığı her düzeltmeyi listeler.
- `src/app/lib/tree.ts` – `flatten()` ağacı ekranda görünen satırların düz listesine çevirir; `search()` eşleşmeleri ve onların atalarını bulur; `valueAt()` yoldan değeri okur.
- `src/app/lib/format.ts` – Güzelleştir, küçült, anahtarları derinlemesine sırala, istatistik.
- `src/app/components/json-tree.ts` – CDK sanal kaydırmalı ağaç bileşeni, klavye ile gezinme (WAI-ARIA tree).
- `src/app/app.ts` – Sayfa: signals ile tüm durum, `computed` ile türetilen her şey.

## En ilginç teknik kararlar
1. **Neden kendi parser'ım?** `JSON.parse` tarayıcıya göre farklı ve çoğu zaman sadece "position 57" gibi mesaj veriyor. Kendi ayrıştırıcım satır/sütun ve "sondaki virgül", "tek tırnak kullanılmış" gibi işe yarar ipuçları veriyor. Doğruluğunu testlerde `JSON.parse` ile aynı sonucu verdiğini kontrol ederek sağladım.
2. **Ağaç özyinelemeli bileşen değil, düz liste.** Özyinelemeli bileşen 10.000 kayıtta on binlerce DOM düğümü üretir. Ben ağacı yalnızca açık düğümleri gezen bir fonksiyonla düz satır listesine çevirip CDK virtual scroll'a veriyorum; DOM'da sadece ekrandaki ~30-70 satır var. Açık/kapalı bilgisi veride değil, yolların tutulduğu bir `Set`'te: veri değişmez (immutable) kalıyor.
3. **Signals ile "bir kez ayrıştır, gerisini türet".** Metin bir `signal`; ayrıştırma sonucu `computed`; satırlar, arama, çıktı, istatistikler onun üstünde `computed`. Büyük girişte ayrıştırma 300 ms bekletiliyor (debounce), küçükte anında.

## "Bu soruyu sorarlarsa"
- **Signals ile `computed` ne zaman yeniden hesaplanır? Zone.js olmadan ekran nasıl güncelleniyor?**
  `computed` tembeldir: yalnızca okuduğu signal'lardan biri değiştiğinde ve biri onu okuduğunda yeniden hesaplanır, sonuç önbellekte tutulur. Uygulama zoneless; Angular, şablonda okunan bir signal değişince ilgili bileşeni kirli işaretleyip değişiklik algılamayı kendisi planlıyor. `OnPush` ile de gereksiz kontroller atlanıyor.
- **`effect` içinde neden `untracked` kullandın?**
  Yeni belge gelince açık düğümleri sıfırlayan effect, `expanded` signal'ını hem okuyup hem yazsaydı kendini tetikleyen bir döngü olurdu. `untracked` ile sadece `value()` bağımlılık olarak kalıyor.
- **Sanal kaydırmada klavye ile aşağı inerken aktif satır DOM'da yoksa ne oluyor?**
  Aktif satır bir yol (path) olarak tutuluyor, DOM öğesi olarak değil. Yolun listedeki sırasını bulup, görünür alanın dışındaysa viewport'u `scrollToOffset` ile kaydırıyorum; satır o zaman çiziliyor ve `aria-activedescendant` ona işaret ediyor.
