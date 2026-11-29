# Kanban Board · Nasıl çalışıyor? (mülakat notu)

## Ne yapar?
Trello benzeri bir görev panosu: "To Do / In Progress / Done" sütunları arasında kartları sürükleyip bırakırsın. Kartın önceliği, etiketi, son tarihi olur. Her şey tarayıcıda kalır (localStorage), sunucu yok.

## Dosyalar
| Dosya | Ne işe yarar |
|---|---|
| `index.html` | Sayfa iskeleti: üst bar, filtreler, kart düzenleme penceresi (`<dialog>`) |
| `src/board.js` | Asıl mantık: kart ekle, taşı, sil, filtrele, dosya doğrula. Ekrana hiç dokunmaz. |
| `src/app.js` | Ekran: çizim, sürükle bırak, klavye, kaydetme, tema |
| `src/styles.css` | Tasarım, koyu tema, mobil uyum |
| `tests/board.test.js` | 13 test, `npm test` ile çalışır |

## Öne çıkan 3 teknik karar
1. **Mantık ile ekran ayrı.** `board.js` saf fonksiyonlardan oluşuyor: tahtayı alır, *yeni* bir tahta döndürür, eskisini değiştirmez (immutability). Bu sayede tarayıcı açmadan test edilebiliyor ve "geri al" özelliği bedavaya geliyor: eski hâli bir listede tutmak yetiyor.
2. **Dışarıdan gelen veriye güvenme.** İçe aktarılan JSON ya da bozulmuş localStorage uygulamayı çökertmesin diye `parseBoard` her şeyi kontrol ediyor; bozuk kartı atıyor, sahipsiz kartı ilk sütuna koyuyor. Kullanıcı yazıları ekrana basılmadan önce HTML kaçışından geçiyor (XSS önlemi).
3. **Erişilebilirlik.** Fare kullanamayan biri de kartları ok tuşlarıyla taşıyabiliyor; kartlar `tabindex` ile odaklanabiliyor, `aria-label` var.

## Sorarlarsa
- **"Neden React kullanmadın?"** → Küçük bir uygulama için derleme adımı ve bağımlılık gerekmiyordu; state yönetimini kendim yazdım: tek state, her değişiklikte `commit()` → kaydet → yeniden çiz. Bu, React'teki "state değişince arayüzü yeniden üret" fikrinin aynısı.
- **"Filtre açıkken sürükleyince sıra bozulmuyor mu?"** → Bırakma yerini görünen kartlara göre bulup, gerçek sütundaki karşılığına çeviriyorum; gizli kartların sırası korunuyor.
- **"Nasıl test ettin?"** → Node'un kendi test aracıyla 13 birim testi: taşıma, sınırlar, filtre, bozuk dosya onarımı. Arayüzü de headless Chrome'da açıp kontrol ettim.

> Not: Bu proje Claude ile birlikte geliştirildi (README'de de yazıyor). Mülakatta "AI ile eşli programlama yaptım, kodu okuyup anlayarak yönettim" demek dürüst ve artı bir cümle.
