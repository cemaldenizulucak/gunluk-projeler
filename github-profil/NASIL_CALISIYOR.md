# GitHub Profile Viewer · Nasıl çalışıyor?

## Ne yapar?
Bir GitHub kullanıcı adı (ya da `@ad` veya `github.com/ad` linki) yazılır; uygulama GitHub'ın herkese açık API'sinden profili ve tüm public repoları çeker. Profil kartı, toplam yıldız/fork sayıları, dil dağılımı pasta grafiği, en çok yıldız alan 5 repo, yıllara göre açılan repo grafiği ve aranabilir/filtrelenebilir repo listesi gösterir. Filtreler adres çubuğunda durduğu için link olarak paylaşılabilir.

## Dosyalar ne işe yarar?
- `src/lib/github.ts`: API çağrıları. Hataları türlerine ayırır (bulunamadı, limit doldu, internet yok), limit başlıklarını okur, 100'den fazla repoyu `Link` başlığına bakarak paralel çeker.
- `src/lib/stats.ts`: Dil dağılımı, toplamlar, en çok yıldızlılar, yıllara göre sayım, filtre ve sıralama. Hepsi saf fonksiyon.
- `src/lib/username.ts`: Kullanıcı adını GitHub kurallarına göre doğrular, linkten adı ayıklar.
- `src/hooks/useProfile.ts`: TanStack Query ile veri çekme ve önbellek.
- `src/hooks/useRepoFilter.ts`: Filtreleri URL'den okur ve URL'ye yazar.
- `src/components/*`: Ekrandaki parçalar (profil kartı, grafikler, repo listesi, hata ekranı).
- `src/pages/ProfilePage.tsx`: Profil sayfası, sadece açılınca yüklenir (grafik kütüphanesi ağır olduğu için).

## En ilginç teknik kararlar
1. **API limitine saygı:** Giriş yapmadan saatte 60 istek hakkı var. Bu yüzden istek atmadan önce kullanıcı adı doğrulanıyor, sonuçlar 5 dakika önbellekte tutuluyor, repolar sadece kullanıcı bulunursa çekiliyor ve kalan hak sağ üstte gösteriliyor. 404 ve limit hataları tekrar denenmiyor çünkü tekrar denemek bir şey değiştirmez.
2. **Durum URL'de:** Seçilen dil, arama ve sıralama `?lang=Go&sort=stars` gibi adreste tutuluyor. Böylece görünüm paylaşılabiliyor, geri tuşu çalışıyor ve sayfa yenilense de kaybolmuyor.
3. **Kod bölme (code splitting):** Recharts büyük bir kütüphane. Profil sayfası `lazy` route ile ayrı dosyaya bölündü; ana sayfa yarı boyutta açılıyor.

## "Bu soruyu sorarlarsa"
**S: Neden `useEffect` içinde `fetch` yerine TanStack Query kullandın?**
C: Önbellek, yükleniyor/hata durumları, tekrar deneme ve iptal (abort) hazır geliyor. Aynı profile dönünce API hakkı harcanmıyor. Elle yazsaydım yarış durumları (race condition) ve önbelleği kendim yönetmem gerekirdi.

**S: React'te bir bileşen ne zaman yeniden render olur, sen gereksiz hesabı nasıl önledin?**
C: State, props ya da context değişince render olur. Repo listesindeki filtreleme ve dil seçenekleri `useMemo` ile sadece repolar veya filtre değişince yeniden hesaplanıyor; yazı yazarken tüm istatistikler baştan hesaplanmıyor.

**S: Hash router'ı neden seçtin?**
C: GitHub Pages sunucu tarafında yönlendirme yapmıyor; `/u/ad` gibi bir adres yenilenince 404 verir. `#/u/ad` şeklinde hash kullanınca yol tarayıcıda kalıyor ve derin linkler her zaman çalışıyor.
