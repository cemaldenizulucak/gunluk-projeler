# Slackline (Gantt Project Planner) · Nasıl çalışıyor? (mülakat notu)

**Ne yapar:** Proje planı çizer. Görevleri birbirine bağlarsın, uygulama tarihleri kendisi hesaplar. Asıl sorusu: "Bu görev gecikirse bitiş tarihi kayar mı?" Kaydırıcıyı oynatınca yeni bitişi ve kayan görevleri gösterir.

**İki kavram:** *Slack (bolluk)*: bir görevin, bitişi etkilemeden kaç iş günü gecikebileceği. *Critical path (kritik yol)*: bolluğu sıfır olan görevler; biri gecikirse proje gecikir.

## Dosyalar
- `engine/calendar.ts`: tarihi iş günü numarasına çevirir, hafta sonu ve tatilleri atlar.
- `engine/plan.ts`: görevler, bağlantılar, döngü kontrolü, dosya okuma ve doğrulama.
- `engine/schedule.ts`: kritik yol hesabı, bolluk, "gecikirse ne olur", sürükleme kuralları.
- `engine/timeline.ts`, `engine/route.ts`: tarih başlıkları ve okların yolu.
- `plan-store.ts`: signal'ler. Kayıtlı plan, geri al, önizleme.
- `components/`: SVG şema, görev paneli, pencereler.

## İlginç teknik kararlar
1. **İş günü ekseni:** Her tarih önce "kaçıncı iş günü" sayısına çevrilir. Hesap düz tam sayı toplama olur; hafta sonu ve tatil sadece giriş ve çıkışta düşünülür. Saat dilimi hatası da olmaz, çünkü tarihler UTC gün numarasıdır.
2. **Önizleme ikinci bir plandır:** Sürüklerken veya gecikme denerken kayıtlı plan değişmez. Yanında ikinci bir takvim hesaplanır, ekrandaki fark (kesikli çerçeve, "+7 days") ikisinin karşılaştırmasıdır. Vazgeçmek için önizlemeyi silmek yeter.
3. **Sürükleme sabit tarih yazmaz:** "Bu tarihten önce başlamasın" kuralı yazar. Bağlantılar görevi zaten o güne itiyorsa hiçbir şey yazmaz; böylece görev önündekileri takip etmeye devam eder.

## Bu soruyu sorarlarsa
- **"Kritik yolu nasıl buluyorsun?"** Görevler topolojik sıraya dizilir. Baştan sona gidince en erken tarihler, sondan başa gidince her görevin bolluğu çıkar. Her görev ve bağlantı bir kez işlenir, yani O(görev + bağlantı). Test: rastgele planlarda her görev tam bolluğu kadar geciktirilir, bitiş kaymamalı; bir gün fazlasında tam bir gün kaymalı.
- **"Angular'da neden signals, sürüklerken yavaşlamıyor mu?"** Kaynak veri tek signal (plan). Takvim, çubuklar, oklar `computed`: sadece bağlı oldukları değişince yeniden hesaplanır. Zone.js olmadığı için her fare hareketi bütün uygulamayı kontrol ettirmez, sadece okunan signal'i değişen bileşen yenilenir.
- **"Döngü olursa (A, B'yi; B, A'yı bekler)?"** Bağlantı eklenmeden önce hedeften kaynağa yol var mı diye genişlik öncelikli arama (BFS) yapılır. Varsa bağlantı reddedilir ve döngü görev adlarıyla gösterilir. Dosyadan gelen planlar da aynı kontrolden geçer.
