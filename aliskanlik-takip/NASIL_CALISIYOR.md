# Steady (Alışkanlık Takibi) · Nasıl çalışıyor?

## Ne yapar?
Alışkanlık ekliyorsun (ad, ikon, renk, hangi günler). Her gün "Bugün" listesinden işaretliyorsun. Uygulama seriyi (streak), en iyi seriyi ve son 30 günde planlanan günlerin yüzde kaçını yaptığını hesaplıyor. 12 aylık ısı haritası (GitHub'daki katkı tablosu gibi) hepsini ya da tek bir alışkanlığı gösteriyor. Veriler tarayıcıda (localStorage) saklanıyor; JSON olarak dışa/içe aktarılabiliyor.

## Dosyalar
- `src/lib/dates.ts`: günleri `"2026-12-12"` gibi metin anahtarlarla tutar, gün ekleme/çıkarma, haftanın günü.
- `src/lib/habits.ts`: seri, en iyi seri, tamamlama oranı, ısı haritası sütunları. Hepsi saf fonksiyon, React'ten bağımsız.
- `src/lib/backup.ts`: Zod şeması ile yedek dosyasını doğrular, hatayı alan adıyla söyler (`habits.0.createdAt`).
- `src/store.ts`: Zustand deposu + `persist` (localStorage). Silmede geri alma için son silineni bellekte tutar.
- `src/components/Heatmap.tsx`: SVG ısı haritası, ok tuşlarıyla gezilir.
- `src/hooks/useToday.ts`: gece yarısı "bugün"ü kendiliğinden yeniler.

## En ilginç 3 teknik karar
1. **Tarih = metin anahtar.** Zaman damgası (timestamp) yerine yerel gün `YYYY-MM-DD` saklanıyor, hesaplar UTC'de yapılıyor. Yaz saati değişiminde ya da saat diliminde bir işaret başka güne kaymıyor. Testte 29 Mart (yaz saati geçişi) özel olarak var.
2. **Adil seri kuralı.** Planlanmamış gün seriyi bozmaz; bugün henüz yapılmadıysa seri dünden sayılır (sabah her gün 0'a düşmez); izin gününde yapılan iş bonus sayılır. Kurallar `habits.test.ts`'de tek tek test edildi.
3. **Isı haritasında "roving tabindex".** 371 hücreden sadece biri Tab sırasında; ok tuşları odağı taşıyor. Klavye kullanıcısı 371 kez Tab'a basmıyor, ekran okuyucu her hücrede "Cuma, 11 Aralık: 2/3 alışkanlık" duyuyor.

## Mülakatta sorulabilecek 3 soru
**S: Neden Context veya useReducer değil de Zustand?**
C: Durum birkaç bileşende kullanılıyor ve kalıcı olmalı. Zustand'ın `persist` ara katmanı localStorage'ı tek satırla bağlıyor, seçici (selector) ile sadece ilgili bileşen yeniden render oluyor. Context'te her değişiklik tüm alt ağacı render ederdi.

**S: React'te `useEffect` temizleme fonksiyonu ne işe yarar? Burada nerede kullandın?**
C: Efekt bir sonraki çalışmadan veya bileşen kaldırılmadan önce temizlenir. `useToday`'de gece yarısı zamanlayıcısını ve `visibilitychange` dinleyicisini, `App`'te `N` kısayolu dinleyicisini ve geri alma bildiriminin zamanlayıcısını temizliyorum; yoksa bellek sızıntısı ve çift tetikleme olur.

**S: Tarihe bağlı kodu nasıl test ettin?**
C: Vitest'te `vi.useFakeTimers({ toFake: ['Date'] })` ile saati 12 Aralık 2026 cumartesiye sabitledim. Sadece `Date` sahte, `setTimeout` gerçek kaldığı için user-event normal çalışıyor. Mantık saf fonksiyonlarda olduğu için çoğu test React'siz ve "bugün"ü parametre alıyor.
