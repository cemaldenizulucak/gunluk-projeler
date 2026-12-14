# Inkboard nasıl çalışıyor? (mülakat notu)

## Ne yapar?
Tarayıcıda çalışan bir çizim tahtası. Kalem, çizgi, ok, dikdörtgen, elips ve silgi var. Çizilen her şey sonradan seçilip taşınabilir, rengi değiştirilebilir, silinebilir. Her adım geri alınır/yinelenir. Tahta tarayıcıya otomatik kaydedilir, PNG ve JSON olarak dışa aktarılır.

## Dosyalar
- `src/lib/shapes.ts`: şekil tipleri (discriminated union), geometri, tıklanan noktada hangi şekil var (hit-test), kalem çizgisini sadeleştirme (RDP).
- `src/lib/history.ts`: komut deseni. Her değişiklik `apply` ve `revert` bilen bir komut; geçmiş `past` / `future` yığınları.
- `src/lib/render.ts`: şekilleri canvas'a çizer, ok başı hesabı, temaya göre renk.
- `src/lib/storage.ts`: Zod şeması, localStorage otomatik kayıt, JSON açma/kaydetme.
- `src/components/BoardCanvas.tsx`: pointer olayları, sürüklerken canlı önizleme.
- `src/components/LayersPanel.tsx`: klavye ve ekran okuyucu için şekil listesi.

## En ilginç teknik kararlar
1. **Piksel değil nesne saklamak.** Canvas'a çizilen pikselleri değil, şekil nesnelerini tutuyorum. Bu sayede silgi "o çizgiyi" siler, şekil taşınır, JSON'a kaydedilir ve tema değişince yeniden doğru renkte çizilir.
2. **Komut deseni (command pattern) ile geri al/yinele.** Her işlem kendini geri almayı bilir. Tüm durumun kopyasını saklamaktan daha az bellek harcar ve "silgi ile 5 şekil sildim" tek adım olarak geri gelir. Silinen şekiller sıradaki yerlerini hatırlar, üst üste binme sırası bozulmaz.
3. **Sürükleme sırasında React state'i değil ref.** Yarım kalan şekil `useRef` içinde; her fare hareketinde sadece canvas yeniden çizilir, geçmişe tek bir komut fare bırakılınca eklenir.

## Bu soruyu sorarlarsa
- **"Undo/redo'yu nasıl yaptın?"** Komut deseniyle: her komutun `apply` ve `revert` fonksiyonu var. Çalışan komut `past`'a girer, geri alınınca `future`'a geçer; yeni bir işlem `future`'ı temizler. Bunları React'te `useReducer` ile bağladım, saf fonksiyon oldukları için kolay test ettim.
- **"Canvas'ta bir şeye tıklandığını nasıl anlıyorsun?"** Canvas'ın kendisi bilmez, ben hesaplıyorum: noktanın çizgi parçasına uzaklığı, dikdörtgenin kenarları, elips için normalize edilmiş yarıçap. Listeyi sondan başa tarıyorum ki en üstteki şekil seçilsin.
- **"React'te canvas'ı her render'da yeniden çizmek yavaş olmaz mı?" (React sorusu)** Canvas çizimi `useLayoutEffect` içinde, sadece şekiller, tema, seçim veya boyut değişince çalışıyor. Sürükleme sırasında ara durumu ref'te tutup sadece çizimi tetikliyorum; ağır bileşen ağacı yeniden hesaplanmıyor. `useLayoutEffect` tarayıcı boyamadan önce çalıştığı için titreme olmuyor.
- **"useEffect ile useLayoutEffect farkı?" (React sorusu)** `useLayoutEffect` DOM güncellendikten hemen sonra, ekrana basılmadan önce senkron çalışır; canvas'ı ekrana yansımadan çizmek için onu kullandım. `useEffect` boyamadan sonra çalışır, otomatik kayıt gibi işler için yeterli.
