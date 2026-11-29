# Kanban Board · Nasıl çalışıyor? (mülakat notu)

**Sürüm 2: React 19 + TypeScript + Vite + Tailwind CSS.** (İlk sürüm sade JavaScript'ti; iş ilanlarında aranan yığına taşındı.)

## Ne yapar?
Trello benzeri bir görev panosu: "To Do / In Progress / Done" sütunları arasında kartları sürükleyip bırakırsın (fare ve dokunmatik), ya da klavyeyle taşırsın. Kartın önceliği, etiketi, son tarihi olur. Her şey tarayıcıda kalır (localStorage), sunucu yok.

## Dosyalar
| Dosya | Ne işe yarar |
|---|---|
| `src/lib/board.ts` | Asıl mantık, tipli: kart ekle, taşı, sil, filtrele, dosya doğrula. React'ten bağımsız. |
| `src/hooks/useBoard.ts` | Uygulama durumu: `useReducer` + geri al yığını + localStorage'a kayıt |
| `src/hooks/useTheme.ts`, `useToast.ts` | Koyu tema ve alttaki bildirim |
| `src/components/*` | Sütun, kart, kart düzenleme penceresi, filtre çubuğu, bildirim |
| `src/App.tsx` | Parçaları birleştirir: sürükle bırak olayları, klavye kısayolları |
| `src/lib/board.test.ts`, `src/App.test.tsx` | 23 test (Vitest + React Testing Library) |
| `vite.config.ts` | Derleme ayarı; `base` GitHub Pages alt klasörü için |

## Öne çıkan teknik kararlar
1. **Mantık ile arayüz ayrı.** `board.ts` saf fonksiyonlar: tahtayı alır, *yeni* tahta döndürür (immutability). React olmadan test edilir, "geri al" bedavaya gelir: eski tahtaları bir listede tutmak yetiyor. Yarın Angular'a geçsem bu dosya aynen kalır.
2. **TypeScript strict.** `Card`, `Board`, `Priority` tipleri sayesinde yanlış öncelik ya da eksik alan derlemede yakalanıyor. `noUncheckedIndexedAccess` açık: `cards[id]` "belki yok" sayılıyor, bu yüzden çökme yok.
3. **Sürükle bırak dnd-kit ile.** HTML5 Drag and Drop API dokunmatik ekranda çalışmıyor; dnd-kit fare ve dokunmatiği aynı şekilde yönetiyor. Başka sütuna geçiş sürüklerken (`onDragOver`), sıralama bırakınca (`onDragEnd`) uygulanıyor. Filtre açıkken bırakılan yer tam listeye göre hesaplanıyor, gizli kartların sırası bozulmuyor.
4. **Dışarıdan gelen veriye güvenme.** İçe aktarılan JSON ya da bozulmuş localStorage `parseBoard`'dan geçer; bozuk kart atılır, sahipsiz kart ilk sütuna konur.

## Mülakatta sorabilecekleri
- **"Neden Redux değil de useReducer?"** Tek ekranlık bir uygulama; durum tek yerde ve küçük. `useReducer` Redux'la aynı fikir (saf reducer, action), ek kütüphane yok. Büyürse Zustand ya da Redux Toolkit'e geçişi kolay.
- **"Neyi test ettin?"** İki katman: mantık fonksiyonları (taşıma, filtreleme, bozuk veri onarma) birim testi; arayüz akışları (kart ekleme, boş başlık hatası, klavyeyle taşıma, silip geri alma, arama) React Testing Library ile kullanıcı gibi tıklayarak.
- **"Erişilebilirlik için ne yaptın?"** Kartlar odaklanabilir, ok tuşlarıyla taşınır; pencere yerel `<dialog>` (odak tuzağı ve Esc hazır); ilerleme çubuğu `role="progressbar"`, bildirimler `aria-live`.
- **"Nasıl yayınlanıyor?"** GitHub Actions her push'ta testleri çalıştırır, Vite ile derler ve GitHub Pages'e yükler. Test kırmızıysa yayın olmaz.
