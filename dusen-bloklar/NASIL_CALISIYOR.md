# Strata (Falling Blocks Puzzle) · Nasıl çalışıyor?

## Ne yapar?
Düşen blok bulmacası, ama zemin sabit değil: bir katman temizlenince altı boşalan kayalar grup halinde düşer ve bazen bir sonraki katmanı kendiliğinden tamamlar (zincir). Kristal toplayınca matkap kazanılır, matkap bir sütunu tamamen boşaltır. Üç mod var: Marathon, Sprint (30 katman, süreye karşı) ve Daily (günün tohumu, herkese aynı kayalar). En iyi 5 koşu tekrar izlenebilir, sonuç meydan okuma linkiyle paylaşılabilir.

## Dosyalar
| Dosya | Görevi |
|---|---|
| `src/engine/pieces.ts` | 11 kaya şekli, matris döndürme, kristal yerleştirme |
| `src/engine/board.ts` | Çarpışma, dolu katman, taşırma (flood fill), zeminin oturması |
| `src/engine/game.ts` | `step(state, inputs)`: kurallar, puan, seviye, matkap |
| `src/engine/replay.ts` | Kayıt biçimi, doğrulama, ekransız simülasyon |
| `src/engine/controls.ts` | Tuş/dokunma → kare başına girdi, basılı tutunca tekrar |
| `src/engine/session.ts` | Saat, kayıt alma, React'in abone olduğu store |
| `src/lib/*` | Canvas çizimi, skorlar, ayarlar, link, ses, demo kaydı |
| `src/components/*`, `src/hooks/*` | Arayüz, oyun döngüsü, klavye |

## En ilginç teknik kararlar
1. **Oyunun tamamı tek bir saf fonksiyon.** `step` her çağrıda tam 1/60 saniye ilerletir. Rastgele sayı üretecinin durumu da oyun durumunun içinde. Bu yüzden aynı tohum + aynı girdiler her zaman aynı oyunu verir. Tekrar izleme bunun üstüne kurulu: ekran görüntüsü değil, sadece tohum ve tuş zamanları saklanır (30 saniyelik koşu 1 KB'ın altında).
2. **Çöken zemin = tabandan flood fill.** Tabandan başlayıp bitişik kayaları işaretliyorum. İşaretlenmeyen her kaya havada demektir ve bir satır iner. Hareket kalmayana kadar tekrarlanır, sonra yeni dolu katman var mı bakılır.
3. **React saniyede 60 kez render etmiyor.** Canvas durumu doğrudan motordan okur. Paneller `useSyncExternalStore` ile küçük bir özete abone; özet sadece görünen bir değer değişince yenilenir. Bunu sayan bir test de var.
4. **Hız ekrana bağlı değil.** Geçen süre biriktirilip tam kareler halinde harcanır; 60 Hz ve 144 Hz ekranda oyun aynı hızdadır. Sekme donarsa oyun ileri sarmaz.

## Mülakatta sorulabilecekler
**S: Neden `useState` ya da `useReducer` değil de `useSyncExternalStore`? (React)**
C: Oyun durumu saniyede 60 kez değişiyor; React state'inde olsaydı bütün ağaç 60 kez render olurdu. Durum React dışında bir sınıfta duruyor, React yalnızca küçük bir anlık görüntüye abone. `getSnapshot` değişiklik yoksa aynı referansı döndürmek zorunda, yoksa sonsuz render olur; o yüzden yeni nesneyi yalnızca bir alan değişince oluşturuyorum.

**S: Tekrarların doğru oynadığını nasıl garanti ediyorsun?**
C: Testte rastgele tuşlara basan koşular bitene kadar oynanıyor, kayıttan tekrar simüle ediliyor ve son durumun birebir aynı olduğu kontrol ediliyor. Kurallar değişirse eski kayıtlar bozulacağı için kayıtlarda sürüm numarası var; eski sürüm yüklenirken eleniyor.

**S: `useEffectEvent` ne işe yarıyor? (React)**
C: Klavye dinleyicisi bir kez eklenir ama her zaman güncel ayarları ve fonksiyonları görür. Normalde ya bağımlılık listesi yüzünden dinleyici sürekli sökülüp takılır ya da eski değerler (stale closure) kullanılırdı.
