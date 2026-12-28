# Counterpart (Diff Viewer) · Nasıl çalışıyor?

## Ne yapar?
İki metni ya da dosyayı karşılaştırıyor. Değişen satırları, satır içinde değişen kelimeleri ve sadece yeri değişmiş blokları gösteriyor. Her değişiklik için eskiyi, yeniyi ya da ikisini seçiyorsun; Result sayfasında birleşmiş metin oluşuyor. Sonuç dosya ya da `git apply` ile uygulanabilen yama (patch) olarak kaydediliyor. Seçim yapılmayan yerde yeni sürüm geçerli.

## Dosyalar
| Dosya | Görevi |
|---|---|
| `src/engine/myers.ts` | Myers algoritması: iki sayı listesi arasındaki en kısa fark |
| `src/engine/diff.ts` | Satırlardan değişiklik blokları, taşınan bloklar, satır eşleştirme |
| `src/engine/inline.ts` | Eşleşen iki satırda değişen kelimeler |
| `src/engine/rows.ts` | Ekrandaki satırların listesi, değişmeyen yerleri katlama |
| `src/engine/merge.ts` | Seçimlerden sonuç metni, taşınan blok kontrolü |
| `src/engine/patch.ts` | Git uyumlu yama çıktısı |
| `src/engine/runner.ts` | Web Worker'ı başlatır, eskiyen hesabı durdurur |
| `src/state/store.ts` | Metinler, seçimler, geri al (Zustand) |
| `src/components/ComparePage.tsx` | Karşılaştırma ekranı, klavye, sanal liste |

## En ilginç teknik kararlar
1. **Satırlar ve kelimeler önce sayıya çevriliyor.** Aynı satır aynı sayıyı alıyor. Böylece tek bir algoritma hem dosyayı hem tek satırı karşılaştırıyor ve metin yerine sayı karşılaştırmak hızlı oluyor.
2. **Süre sınırlı.** Sadece bir tarafta bulunan satırlar baştan ayrılıyor, bu sonucu bozmuyor. Metinler yine de çok farklıysa arama yarıda kesiliyor ve ekranda sonucun en kısa fark olmayabileceği yazıyor. Git de benzer bir sınır kullanıyor.
3. **Taşınan blok uyarısı.** Taşınan blok iki ayrı değişiklik olarak görünür: bir yerden silinmiş, başka yere eklenmiş. Birinde eskiyi, ötekinde yeniyi seçersen blok ya kaybolur ya iki kez yazılır. Uygulama bunu fark edip tek tıkla düzeltme öneriyor.

## Mülakatta sorulabilecekler
**S: Myers algoritması nasıl çalışıyor?**
C: Eski metinden yeni metne giden yolu bir ızgarada yürümek gibi düşünüyorum: sağa gitmek silmek, aşağı gitmek eklemek, çapraz gitmek aynı satır. Algoritma 0, 1, 2... değişiklikle en uzağa nereye varılabildiğine bakıyor. Ben iki uçtan aynı anda arayan halini yazdım; ortada buluşunca problem ikiye bölünüyor ve bellek satır sayısıyla orantılı kalıyor.

**S: 50.000 satırda sayfa neden donmuyor? (React)**
C: İki nedenle. Hesap Web Worker'da, yani arayüzden ayrı bir iş parçacığında yapılıyor. Ekranda da sadece görünen satırlar var (TanStack Virtual), testimde yaklaşık 40 satırdı. Satır bileşenleri `memo` ile sarılı, kaydırınca aynı kalan satırlar yeniden çizilmiyor.

**S: `useEffectEvent` ne işe yaradı? (React)**
C: Klavye dinleyicisini pencereye bir kez bağlıyorum. Dinleyicinin güncel seçimi ve listeyi görmesi gerekiyor. `useEffectEvent` hep son değerleri okuyor, efektin bağımlılığı olmadığı için dinleyici her render'da sökülüp takılmıyor.

**S: Doğru çalıştığını nasıl biliyorsun?**
C: 1.500 rastgele girdide sonucu, yavaş ama basit olan klasik ortak dizi tablosuyla karşılaştıran bir test var. Geliştirirken 250 rastgele metin çiftinin yamasını gerçek `git apply` ile de denedim; hepsi doğru sonucu verdi.
