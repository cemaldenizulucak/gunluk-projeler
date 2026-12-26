# Millrace (Node Flow Editor) · Nasıl çalışıyor?

## Ne yapar?
Kutuları (düğümleri) kablolarla bağlayarak veri işleme akışı kuruyorsun: tablo yükle, süz, birleştir, grupla, grafiğini çiz. Bir ayarı ya da kaydırıcıyı değiştirince sonuçlar anında güncelleniyor. Tablo, sayı ve metin kabloları farklı renk ve şekilde; uymayan bağlantı kurulamıyor ve nedeni yazıyor. Akış tarayıcıda saklanıyor, SVG resim ya da JSON olarak kaydedilebiliyor.

Açılıştaki örnek "Yağmurlu günlerde daha mı az satılıyor?" sorusunu cevaplıyor. Fırın ve hava verileri uydurma örnek veridir.

## Dosyalar
| Dosya | Görevi |
|---|---|
| `src/engine/nodes.ts` | 15 düğüm türünün tanımı: girişler, çıkışlar, ayarlar, hesap |
| `src/engine/graph.ts` | Bağlantı kuralları, döngü kontrolü, topolojik sıralama |
| `src/engine/runner.ts` | Akışı çalıştırır, değişmeyen sonuçları tekrar kullanır |
| `src/engine/formula.ts` | `qty * (price - cost)` gibi formülleri çözer ve çalıştırır |
| `src/flow/layout.ts` | Otomatik yerleşim (Arrange düğmesi) |
| `src/flow/geometry.ts`, `viewport.ts`, `wiring.ts` | Boyutlar ve kablo eğrisi, yakınlaştırma, sürüklenen kablonun hedefi |
| `src/state/store.ts` | Bütün düzenleme işlemleri ve geri al (Zustand) |
| `src/components/FlowCanvas.tsx` | Fare, dokunma ve klavye hareketleri |
| `src/components/scene/*` | Kart, kablo ve grafiklerin SVG çizimi |

## En ilginç teknik kararlar
1. **Sadece değişen yer hesaplanıyor.** Düğümler topolojik sırayla çalışıyor. Bir düğümün ayarı ve girişleri bir önceki çalıştırmadakiyle aynı nesneyse eski sonuç kullanılıyor. Veriler hiç yerinde değiştirilmediği için `===` karşılaştırması yetiyor. Sol altta "Last change calculated 7 of 11 nodes" yazısı bunu gösteriyor.
2. **Boyutlar ekrandan ölçülmüyor, hesaplanıyor.** Kartın boyutu türünden belli. Böylece kablolar, yerleşim, seçim ve SVG çıktısı aynı saf fonksiyonları kullanıyor ve tarayıcı olmadan test edilebiliyor.
3. **Ekran ve SVG dosyası aynı bileşenlerden çıkıyor.** Kartlar sadece SVG öğeleriyle çiziliyor. Dışa aktarırken aynı bileşenler `react-dom/server` ile metne çevriliyor, CSS değişkenleri gerçek renklerle değiştiriliyor. Bu kütüphane sadece gerektiğinde indiriliyor.
4. **Otomatik yerleşim (Sugiyama yöntemi).** Önce her düğüme sütun veriliyor, sonra kablo kesişmeleri azaltılıyor, en son düğümler komşularına yaklaştırılıyor. Rastgele grafiklerle test ediliyor: hiçbir kart üst üste gelmemeli, kablolar hep sağa gitmeli.

## Mülakatta sorulabilecekler
**S: Döngüyü nasıl engelliyorsun?**
C: A'dan B'ye kablo çekilirken B'den başlayıp ileriye doğru bütün düğümleri geziyorum. A'ya ulaşılıyorsa bu kablo döngü yapar ve reddedilir. Dosyadan açarken de aynı kontrol çalışıyor.

**S: Sürüklerken React neden yavaşlamıyor? (React)**
C: Kartlar `memo` ile sarılı. Sürüklerken sadece taşınan kartın nesnesi değişiyor, diğer kartların prop'ları aynı kaldığı için tekrar çizilmiyorlar. Konum değişince hesap da yapılmıyor. Basılı tutulan hareketin bilgisi state yerine `useRef` içinde duruyor, çünkü ekranda görünmüyor.

**S: Wheel olayını neden `useEffect` ile bağladın? (React)**
C: React tekerlek olayını passive olarak bağlıyor, `preventDefault` çalışmıyor ve Ctrl + tekerlek bütün sayfayı büyütüyor. Bu yüzden `passive: false` ile elle bağlıyorum. Güncel fonksiyonu `useEffectEvent` ile okuduğum için olay her render'da yeniden bağlanmıyor.

**S: Formül için neden `eval` kullanmadın?**
C: `eval` başkasından gelen bir akış dosyasındaki kodu çalıştırabilirdi. Ben formülü küçük bir ayrıştırıcı (Pratt parser) ile ağaca çeviriyorum; sadece izin verilen işlemler ve fonksiyonlar var. Hatanın yerini ve nedenini de söyleyebiliyorum.
