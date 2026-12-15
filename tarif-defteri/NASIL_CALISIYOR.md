# Recipe Box (tarif-defteri) · Nasıl çalışıyor?

## Ne yapar?
Tarayıcıda çalışan bir tarif defteri. Tarif ekler, düzenler, silersin (geri alınabilir). "Mutfağımda ne var?" kutusuna elindeki malzemeleri yazınca tarifler, malzemelerin ne kadarına sahip olduğuna göre sıralanır ve eksikler listelenir. Tarif sayfasında porsiyonu değiştirince bütün ölçüler yeniden hesaplanır (½, ⅓ gibi mutfak kesirleriyle). "Alışveriş listesine ekle" deyince aynı malzemeler tarifler arası, birim farkı olsa bile toplanır (200 g + 0,5 kg = 700 g). Her şey IndexedDB'de saklanır, sunucu ve hesap yok. JSON yedek alıp geri yüklenebilir.

## Dosyalar
- `src/app/lib/quantity.ts`: "1 1/2 cups flour" gibi satırı miktar/birim/ada ayırır, kesirleri biçimler, kg→g dönüşümü ve porsiyon çarpanı.
- `src/app/lib/search.ts`: metin, etiket, süre filtreleri ve "mutfağımda ne var" sıralaması (kapsama oranı, eksik listesi).
- `src/app/lib/shopping.ts`: malzemeleri alışveriş listesine birleştirir.
- `src/app/lib/validate.ts`: yedek dosyasını okur, bozuk tarifleri nedeniyle raporlar, asla hata fırlatmaz.
- `src/app/storage.ts`: depolama arayüzü; IndexedDB ve bellek (test) uygulamaları, `InjectionToken` ile seçilir.
- `src/app/recipe.store.ts`: signals ile tüm durum (tarifler, liste, filtreler), geri alma, içe/dışa aktarma.
- `src/app/pages/*`: liste, detay, form, alışveriş listesi, bulunamadı sayfaları (lazy-load).
- `src/app/app.spec.ts`: gerçek router ile uçtan uca kullanıcı akışı testleri; `lib/*.spec.ts`: saf mantık testleri.

## En ilginç teknik kararlar
1. **Mantık Angular'dan bağımsız saf fonksiyonlarda.** Ayrıştırma, ölçekleme, eşleştirme ve birleştirme `lib/` içinde; bu yüzden hızlı birim testleri var ve bileşenler sadece signal'leri şablona bağlıyor.
2. **Alışveriş listesinde anahtar = malzeme adı + temel birim.** kg→g, l→ml çevrilip toplanıyor, gösterirken tekrar okunur birime çevriliyor (1500 g → 1.5 kg). Uyumsuz birimler (cup ve ml) ayrı satırda kalıyor, yanlış toplama yapılmıyor.
3. **Depolama DI ile değiştirilebilir.** `RECIPE_STORAGE` token'ı tarayıcıda IndexedDB, testte bellek veriyor. Store önce signal'i güncelliyor, veritabanına arka planda yazıyor; yazma başarısız olursa uyarı bandı çıkıyor.
4. Testte yakalanan gerçek hata: malzeme çiplerinde iki hızlı Enter'da ikincisi birinciyi siliyordu (input + output, ebeveyn yeniden çizilmeden eski listeyi görüyordu). `model()` signal'ine geçince düzeldi ve bunun için test eklendi.

## "Bu soruyu sorarlarsa"
- **Signals, `computed` ve `linkedSignal` farkı ne?** `signal` yazılabilir değer, `computed` başka signal'lerden türeyen salt okunur değer. `linkedSignal` hem türetilir hem yazılabilir: porsiyon sayısı tarifin kendi porsiyonuyla başlar, kullanıcı değiştirebilir, başka tarife geçince kendiliğinden sıfırlanır.
- **Zoneless change detection ne demek, sende nasıl çalışıyor?** Zone.js yok; Angular, şablonda okunan bir signal değişince ya da şablon olayı tetiklenince o bileşeni yeniden çizer. Bütün durum signal olduğu için ekstra bir şey gerekmiyor; testlerde `fixture.whenStable()` ile render bekleniyor.
- **Neden localStorage değil IndexedDB?** IndexedDB asenkron (ana thread'i bloklamaz), çok daha büyük kota, nesneleri doğrudan saklar ve id ile tek tarifi güncelleyebilir. Tarifler büyüdükçe localStorage'ın 5 MB sınırı ve tüm JSON'u her seferinde yazma maliyeti sorun olurdu.
