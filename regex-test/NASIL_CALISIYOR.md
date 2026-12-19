# Regex Tester · Nasıl çalışıyor? (mülakat notu)

**Ne yapar:** JavaScript düzenli ifadelerini canlı test eder. Desen ve metin yazıldıkça eşleşmeler metinde renklenir, her eşleşmenin grupları (numaralı ve isimli) konumlarıyla listelenir, `replace` önizlemesi ve kopyalanabilir JS kodu çıkar, desen parça parça İngilizce açıklanır. 10 hazır desen var. Çalışma tarayıcıda kalır, paylaşım linkiyle açılabilir.

## Dosyalar
- `src/app/lib/engine.ts`: saf TS motor. Deseni derler, tüm eşleşmeleri ve grup konumlarını toplar, replace ve vurgulama parçalarını üretir.
- `src/app/lib/explain.ts`: deseni tek geçişte token'lara ayıran küçük tarayıcı (anchor, sınıf, grup, lookaround, niceleyici, geri başvuru).
- `src/app/lib/presets.ts`, `state.ts`: hazır desenler; durumun doğrulanması ve URL'ye (hash) yazılması.
- `src/app/regex.worker.ts` + `regex-runner.ts`: eşleştirme Web Worker'da çalışır, 1,5 sn'de bitmezse worker öldürülür.
- `src/app/app.ts`: sayfa. Girdiler signal, sonuç `resource()` ile gelir.
- `components/`: vurgulu metin, eşleşme listesi + grup tablosu, açıklama paneli.

## İlginç teknik kararlar
1. **Web Worker + zaman aşımı:** `(a+)+$` gibi desenler "catastrophic backtracking" ile sekmeyi dondurur ve JS'te bir regex'i yarıda kesmenin yolu yok. Çözüm: eşleştirmeyi worker'da yapmak, süre dolarsa `worker.terminate()` ve sonraki tuşta yeni worker. Testlerde Worker olmadığı için aynı kod ana iş parçacığında çalışır.
2. **`resource()` + `linkedSignal`:** Her girdi değişiminde `resource` yeni bir analiz başlatır ve eskisini `abortSignal` ile iptal eder (yarış durumu yok). Yeni sonuç gelene kadar `linkedSignal` son sonucu ekranda tutar, ekran titremez. Sözdizimi hatası ise anında, senkron kontrol edilir.
3. **`d` bayrağı (hasIndices):** Motor her zaman `d` ekler, böylece her grubun başlangıç/bitiş konumu motorun kendisinden gelir. Boş eşleşmelerde `lastIndex` elle ilerletilir (u modunda emoji gibi çift karakterleri bölmeden), yoksa `x*` sonsuz döngüye girer.

## Bu soruyu sorarlarsa
- **"Angular'da signal ile resource farkı ne?"** Signal senkron bir değer tutar. `resource()` ise signal'lere bağlı asenkron bir yükleyici: parametreler değişince yeniden çalışır, öncekini iptal eder, `value()`, `isLoading()`, `error()` signal'lerini verir. Burada worker'a giden isteği `resource` yönetiyor.
- **"Zoneless'ta değişiklik algılama nasıl tetikleniyor?"** Zone.js yok; template'te okunan signal değişince Angular o bileşeni kirli işaretler ve yeniden çizer. Worker'dan gelen mesaj da `resource` üzerinden signal'e yazıldığı için ekstra `ChangeDetectorRef` gerekmedi.
- **"Kullanıcı kötü bir regex yazarsa uygulama donar mı?"** Hayır. Eşleştirme ana iş parçacığında değil, worker'da; 1,5 sn'de bitmezse worker sonlandırılır ve ekranda nedeni (catastrophic backtracking) ve nasıl düzeltileceği yazar. Eşleşme sayısı da 1000 ile sınırlı.
