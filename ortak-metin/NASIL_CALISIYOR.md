# Meanwhile (Offline-First Shared Editor) · Nasıl çalışıyor?

## Ne yapar?
İki kişi aynı metni internetsizken ayrı ayrı değiştiriyor. Bağlantı gelince iki kopya aynı metne dönüşüyor, kimsenin yazdığı kaybolmuyor. Arada karar veren bir sunucu yok. Uygulama bir de insanın bakması gereken yerleri listeliyor: ikisi aynı yere yazmışsa ya da biri, ötekinin sildiği cümlenin içine yazmışsa. "Add a window" ile başka bir pencerede üçüncü kişi de katılabiliyor.

## Dosyalar
| Dosya | Görevi |
|---|---|
| `src/engine/doc.ts` | Ortak metin (CRDT): karakter ağacı, ekleme ve silme işlemleri |
| `src/engine/edit.ts` | Metin kutusunda neyin değiştiğini bulur |
| `src/engine/undo.ts` | Sadece kendi değişikliğini geri alma |
| `src/engine/merge.ts` | Birleşmeden sonra kontrol edilecek yerler |
| `src/engine/codec.ts` | İşlemleri sıkıştırır (yazılan cümle tek kayıt olur) |
| `src/net/peer.ts` | Bir kişi: metni, bağlantısı, imleci, geri alması |
| `src/net/bus.ts` | Kopyalar arası mesaj (BroadcastChannel) |
| `src/net/room.ts` | Ana pencere: Ada ve Ben, kaydetme, yeni metin |
| `src/components/` | Ekranlar |

## En ilginç teknik kararlar
1. **Konum yerine komşu.** "12. sıraya ekle" demek, başkası daha önceye bir şey yazınca yanlış olur. Bunun yerine her karakterin değişmeyen bir kimliği var ve yeni karakter "şu harfin sağına" diye ekleniyor. Yöntemin adı CRDT, kullandığım algoritma Fugue. Aynı yere yazılan iki kelimenin harfleri birbirine karışmıyor.
2. **Harfler birleşir, anlam birleşmez.** Ada "Thursday", Ben "Saturday" yazınca sonuç "ThursdaySaturday" oluyor. Algoritma için doğru, insan için değil. Bu yüzden bu yerleri bulup tek tıkla seçtiren bir liste ekledim.
3. **İki panelin gizli bağlantısı yok.** Aynı sayfadaki iki kopya da ayrı pencereler gibi mesajlaşıyor. Demo bu yüzden gerçek protokolü gösteriyor.

## Mülakatta sorulabilecekler
**S: Bağlantı gelince neyin eksik olduğunu nasıl biliyorsun?**
C: Her kopya, her kişiden kaç işlem gördüğünü tutuyor. Bağlanınca bu sayıları gönderiyor, karşı taraf sadece eksikleri yolluyor. Mesaj iki kez ya da ters sırayla gelirse sorun olmuyor: tekrar olan atlanıyor, erken gelen bekletiliyor.

**S: Silinen karakterleri neden saklıyorsun?**
C: İnternetsiz biri tam o karakterin yanına yazıyor olabilir. Karakteri tamamen silsem onun yazısının yeri belli olmaz. Bedeli, metnin zamanla büyümesi. Temizlemek için herkesin silmeyi gördüğünden emin olmak gerekir, bunu yapmadım.

**S: Neden `useState` değil de `useSyncExternalStore`? (React)**
C: Metin React'in dışında, bir sınıfta duruyor ve başka pencereden gelen mesajla da değişiyor. `useSyncExternalStore` böyle dış kaynaklar için var. Tek şartı, değişiklik yoksa aynı nesneyi döndürmek; yoksa sonsuz render olur. Bu yüzden görünümü saklayıp sadece değişince yeniden kuruyorum.

**S: Başkası yazınca imlecin neden kaymıyor? (React)**
C: İmleci sayı olarak değil, solundaki karakterin kimliğiyle tutuyorum. Yeni metin gelince yerini yeniden hesaplayıp `useLayoutEffect` içinde, ekran çizilmeden önce yerleştiriyorum.

**S: Doğru çalıştığını nasıl biliyorsun?**
C: 300 rastgele oturumda üç kişi yazıyor, mesajlar karışık sırayla ve tekrarlı gidiyor, sonunda metinler aynı olmak zorunda. 60 oturumda buna geri alma ve bağlantı kopması da ekleniyor.
