# Afterbell (Trading Journal) · Nasıl çalışıyor? (mülakat notu)

**Ne yapar:** İşlem günlüğü. Broker dosyasını içe aktarır, işlem başına ortalama sonucu R olarak gösterir ve bunun gerçek bir avantaj mı yoksa şans mı olduğunu %95 aralıkla söyler. "Bu alışkanlığı bıraksaydım ne olurdu?" sorusunu iki sermaye eğrisiyle karşılaştırır.

**R nedir:** İşlemin sonucu / işlemde riske atılan para (giriş ile stop arası). +2R, riskin iki katı kazanç demek. Farklı büyüklükteki işlemleri karşılaştırılabilir yapar.

## Dosyalar
- `engine/trade.ts`: işlem modeli, net sonuç, risk, R ve doğrulama kuralları.
- `engine/stats.ts`: kazanma oranı, profit factor, sermaye eğrisi, en büyük düşüş, bootstrap aralığı.
- `engine/breakdown.ts`: etikete, sembole, güne göre gruplar ve "çıkarınca ne olur" hesabı.
- `engine/fills.ts`: tek tek emirleri işlemlere birleştirir (kademeli giriş/çıkış, yön değiştirme).
- `engine/csv.ts`, `engine/import.ts`: CSV, sayı ve tarih okuma, sütun tahmini, tekrar kontrolü.
- `journal-store.ts`: signal'ler. Ham veri tek yerde, bütün rakamlar `computed`.
- `components/`: ekranlar; grafikler kütüphanesiz SVG.

## İlginç teknik kararlar
1. **Bootstrap ile %95 aralık:** İşlemler 2.000 kez rastgele yeniden örneklenir, ortalamaların ortadaki %95'i alınır. R dağılımı çarpıktır (kayıplar -1R civarında durur, kazançlar uzar), bu yüzden çan eğrisi varsaymaktan daha uygun. 20 işlemin altında uygulama yorum yapmaz.
2. **Tutma süresine göre "çıkar" yok:** Kaybeden işlem stopa hızlı değer. "Kısa süren işlemleri çıkar" demek, sonucu bilerek kayıpları silmek olur (look-ahead bias). Sadece girişte bilinen özellikler kural olabilir.
3. **Emirleri işleme çevirme:** Pozisyon açılınca işlem başlar, sıfırlanınca biter. Bir emir long'u kapatıp short açıyorsa komisyonuyla birlikte ikiye bölünür. 300 rastgele geçmişte "işlemlerin toplamı = hareket eden nakit" kuralı test edilir.

## Bu soruyu sorarlarsa
- **"`linkedSignal`'i nerede, neden kullandın?"** İçe aktarmada sütunlar ve tarih biçimi önce tahmin ediliyor, kullanıcı düzeltebiliyor. `computed` yazılamaz, `signal` ise yeni dosyada eski değerde kalır. `linkedSignal` ikisinin arası: yazılabilir, ama bağlı olduğu değer değişince yeniden tahmin eder.
- **"Zoneless Angular'da ekran nasıl güncelleniyor?"** Zone.js yok. Şablonun okuduğu signal değişince Angular o bileşeni yeniden çizer. Store'da sadece ham veri (işlemler, filtreler) yazılıyor, gerisi `computed` olduğu için rakamlar birbirinden kopamaz.
- **"Aynı dosya iki kez yüklenirse?"** Her işlem alanlarından oluşan bir anahtarla günlükteki kayıtlarla sayılarak eşleştirilir. Dosya içinde birebir aynı iki satır gerçek iki işlem olabilir, o yüzden sadece günlükte zaten olan kadarı atlanır.
