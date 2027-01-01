# Handover (Shift Scheduler) · Nasıl çalışıyor? (mülakat notu)

**Ne yapar:** Bir ekibin haftalık vardiyasını dağıtır. Dinlenme süresi, izin, yetkinlik, haftalık saat ve üst üste çalışma kurallarına uyar. Bir vardiya boş kalıyorsa nedenini gösterir, daha iyisinin mümkün olmadığını ispatlar ve hangi tek değişikliğin işe yarayacağını söyler.

**Üç kavram:** *Kısıt (constraint)*: bozulamayan kural, "iki vardiya arası 11 saat" gibi. *Benzetimli tavlama (simulated annealing)*: planı küçük adımlarla değiştirip iyiye giden arama; başta kötü adımlara da izin verir ki takılıp kalmasın. *Çekirdek (core)*: hepsi birden doldurulamayan en küçük vardiya grubu.

## Dosyalar
- `engine/model.ts`: ekip, vardiyalar ve bir haftanın planlayıcıya giden verisi.
- `engine/board.ts`: kim ne zaman çalışıyor; bütün kurallar burada.
- `engine/optimise.ts`: iyi ve adil planı bulan arama.
- `engine/prove.ts`: neyin imkânsız olduğunu gösteren tam arama ve en küçük neden.
- `engine/plan.ts`: ikisini birleştirir, önerileri dener.
- `planner.ts` ve `planner.worker.ts`: hesabı Web Worker'da çalıştırır ve durdurur.
- `roster-store.ts`: signal'ler. Ekip, haftalar, seçim, geri al.
- `components/`: haftalık çizelge, sonuç, vardiya ve kişi panelleri, kurallar penceresi.

## İlginç teknik kararlar
1. **İki ayrı arama:** Tavlama hızlı ve adil plan bulur ama "daha iyisi yok" diyemez. Tam arama bunu diyebilir ama yavaştır. Bu yüzden ikincisine sadece evet/hayır sorusu sorulur: "en fazla 0 boşla olur mu, 1 boşla olur mu?"
2. **Erken eleme:** Tam arama her adımda önce vardiyalarla kişileri eşleştirmeyi dener (bipartite matching). Kişi yetmiyorsa o dalı hemen bırakır. Bu olmasa basit bir saat eksikliğinde bile bütün sıralamaları denerdi.
3. **Kurallar tek yerde:** Planlayıcı, ispat ve ekrandaki "neden olmaz" yazısı aynı fonksiyonu kullanır. Ekranda yazanla planlayıcının yaptığı çelişemez.

## Bu soruyu sorarlarsa
- **"En küçük nedeni nasıl buluyorsun?"** Boş vardiyadan başlarım. Ona engel olan vardiyaları tek tek eklerim, grup imkânsız olunca dururum. Sonra her vardiyayı çıkarıp bakarım: onsuz da imkânsızsa gereksizdir. Kalanların hepsi gereklidir.
- **"Doğru olduğunu nereden biliyorsun?"** 250 küçük rastgele haftada bütün planları tek tek deneyen yavaş bir kontrol yazdım. Planlayıcının boş bıraktığı vardiya sayısı en iyi planınkiyle aynı olmak zorunda. Büyük haftada tam arama adım sınırına takılırsa uygulama "ispatlanmadı" der.
- **"Angular tarafında ne kullandın?"** Zone.js yok, signals var. Ekip ve seçim `signal`; kurallar, satırlar ve "kim alabilir" listesi `computed`. Worker ara planları gönderdikçe tek bir signal değişir, çizelge canlı dolar. Worker'ı bir servis yönetir, bileşenler ona `inject()` ile ulaşır. Testte Worker olmadığı için aynı servis hesabı sayfada yapar.
