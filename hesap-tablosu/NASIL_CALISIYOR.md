# Cellgraph (Mini Spreadsheet) · Nasıl çalışıyor? (mülakat notu)

**Ne yapar:** Tarayıcıda çalışan küçük bir hesap tablosu. Formül motoru sıfırdan yazıldı (38 fonksiyon). Bir hücre değişince sadece ondan etkilenen formüller yeniden hesaplanır; yan panel hücrenin neyi okuduğunu, onu kimin kullandığını ve son hesaplama sırasını gösterir. Fareyle formül yazma, kopyala/kes/yapıştır, satır-sütun ekle/sil, geri al, CSV var.

## Dosyalar
- `engine/tokenizer.ts` → `parser.ts` → `evaluate.ts`: metin önce parçalara, sonra ağaca (AST), sonra değere dönüşür.
- `engine/functions.ts`: SUM, IF, VLOOKUP gibi fonksiyonlar.
- `engine/calc-order.ts`: hesaplama sırası ve döngü bulma (Tarjan algoritması).
- `engine/sheet.ts`: hücreler, bağımlılık grafiği, artımlı hesaplama.
- `engine/rewrite.ts`: kopyalama, taşıma, satır ekleme/silmede formüldeki adresleri günceller.
- `sheet-store.ts`: motoru signal'lerle ekrana bağlar; seçim, geri al, pano burada.
- `edit-session.ts`: o an yazılan formül; hücre içi editör ile formül çubuğu aynı durumu paylaşır.
- `components/`: ızgara, formül alanı, öneri kutusu, inceleme paneli.

## İlginç teknik kararlar
1. **Artımlı hesaplama:** Değişen hücreden başlayıp grafikte ileri doğru gidilir, sadece etkilenenler bulunur. Kredi örneğinde tutarı değiştirmek 302 formülün 243'ünü çalıştırır, bütçede bir harcama 25'in 9'unu. Aralıklar (`A1:A100`) grafiğe tek tek kenar olarak eklenmez, dikdörtgen olarak kontrol edilir.
2. **Tek algoritmayla hem sıra hem döngü:** Tarjan'ın "güçlü bağlı bileşenler" algoritması bağımlılıkları önce verir (bu zaten hesaplama sırası), birden fazla hücreli bileşen ise dairesel başvurudur (`#CYCLE!`). Özyineleme yerine kendi yığınını kullanır, 5.200 hücrelik zincirde bile "stack overflow" olmaz.
3. **Rastgele test:** 1.600 rastgele düzenleme yapılır ve her adımda artımlı sonuç, sıfırdan tam hesaplamayla karşılaştırılır. Tek tek örnek yazarak yakalanamayacak hataları bulur.

## Bu soruyu sorarlarsa
- **"Formülü neden `eval` ile çalıştırmadın?"** Güvenlik (CSV'den gelen metin kod çalıştırabilirdi) ve kontrol: kendi ağacım olunca hangi hücrelere bağlı olduğunu biliyorum, hata mesajını ben seçiyorum, `IF` seçilmeyen dalı hesaplamıyor.
- **"Motor değişebilir (mutable) bir sınıf, Angular değişikliği nasıl görüyor?"** Store'da bir `version` signal'i var, her değişiklikte artıyor. Okuma fonksiyonları önce onu okuduğu için bütün `computed`'lar buna bağlanıyor ve yeniden hesaplanıyor. Böylece motor Angular'dan habersiz ve tek başına test edilebilir.
- **"Zoneless Angular'da karşılaştığın bir sorun?"** Tuşa basınca editör bir sonraki çizimde açılıyordu, hızlı yazılan ikinci harf kayboluyordu. Editörü açarken `ApplicationRef.tick()` ile hemen çizdirerek çözdüm; hatayı gerçek tarayıcı denemesinde buldum.
