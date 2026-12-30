# Standing (Calendar with Recurring Events) · Nasıl çalışıyor? (mülakat notu)

**Ne yapar:** Hafta ve ay takvimi. Asıl konusu tekrar eden etkinlikler: "her iki haftada bir Salı", "ayın son Cuması" gibi. Bir tarihi, o tarihten sonrasını veya hepsini değiştirebilirsin; sonuç kaydetmeden önce takvimde görünür.

**Üç kavram:** *Seri*: tek kayıt + tekrar kuralı. *İstisna*: seriden silinen veya taşınan tek tarih. *Saat değişimi (DST)*: bazı ülkelerde saatler yılda iki kez kayar. New York'taki 10:00 toplantısı Türkiye'de kışın 18:00, yazın 17:00 olur.

## Dosyalar
- `engine/time.ts`: gün numarası, duvar saati ve gerçek an arasında çeviri; saat değişimlerini bulur.
- `engine/rule.ts`: tekrar kuralından tarihleri üretir.
- `engine/events.ts`: seri, istisnalar ve "bu tarih / bu ve sonrası / hepsi" düzenlemeleri.
- `engine/layout.ts`: çakışan etkinlikleri yan yana dizer.
- `engine/ics.ts`: takvim dosyası okuma ve yazma.
- `calendar-store.ts`: signal'ler. Etkinlikler, açık taslak, sürükleme, geri al.
- `event-db.ts`: IndexedDB kaydı. `components/`: hafta, ay, etkinlik paneli, kenar çubuğu.

## İlginç teknik kararlar
1. **Tarihler saklanmaz, hesaplanır:** Sonsuz tekrar eden bir etkinliğin bütün tarihleri yazılamaz. Sadece kural ve istisnalar saklanır, ekrandaki günler için hesaplanır.
2. **Saat, etkinliğin kendi şehrinde tutulur:** Etkinlik "New York saatiyle 10:00" diye kaydedilir, UTC olarak değil. UTC'ye çizim anında çevrilir. UTC saklansaydı saatler değişince toplantı oradakiler için bir saat kayardı.
3. **Önizleme ve kayıt aynı fonksiyon:** Paneldeki taslak `applyEdit`'ten geçip takvimde gösterilir. Kaydet'e basınca aynı fonksiyonun sonucu saklanır. İki ayrı kod olmadığı için ekranda görünenle kaydedilen farklı olamaz.

## Bu soruyu sorarlarsa
- **"Bu ve sonrası nasıl çalışıyor?"** Seri ikiye bölünür: ilk parça bir gün önce biter, ikinci parça o tarihte yeni bir kimlikle başlar. "10 kez" denmişse kalan sayı ikinci parçaya geçer, istisnalar da kendi taraflarında kalır.
- **"Çakışan etkinlikleri nasıl yan yana diziyorsun?"** Başlangıca göre sıralanır, her etkinlik ilk boş sütuna konur. Birbirine değenler bir grup olur ve aynı sütun sayısını paylaşır. Sağında boşluk olan etkinlik oraya doğru genişler.
- **"Angular tarafında ne kullandın?"** Zone.js yok, signals var. Etkinlikler, taslak ve sürükleme `signal`; önizleme, ekrandaki tarihler ve yerleşim `computed`. Sürüklerken tek signal değişir, sadece ona bağlı olanlar yeniden hesaplanır. Store ve veritabanı `inject()` ile gelir; testte aynı servisler sahte IndexedDB ile çalışır.
