# Pingbox · Mini API Client: nasıl çalışıyor?

## Ne yapar?
Tarayıcıda çalışan küçük bir API istemcisi (Postman'in hafif hali). Metot, URL, parametre, başlık ve JSON gövdesiyle istek hazırlar, gönderir; durum kodu, süre, boyut, başlıklar ve renklendirilmiş JSON cevabını gösterir. `{{baseUrl}}` gibi değişkenler, son 50 isteğin geçmişi, cURL içe/dışa aktarma ve iptal/zaman aşımı var. Sunucu yok; istekler doğrudan tarayıcıdan API'ye gider.

## Dosyalar
- `src/App.tsx`: ana durum. Formu (React Hook Form) kurar, değişkenleri, geçmişi ve cevabı tutar, isteği gönderir.
- `src/components/RequestPanel.tsx`: URL çubuğu ve sekmeler; URL ile parametre tablosunu iki yönlü senkron tutar.
- `src/components/KeyValueEditor.tsx`: parametre/başlık satırları (`useFieldArray`).
- `src/components/ResponsePanel.tsx`: boş, yükleniyor, hata ve sonuç ekranları.
- `src/lib/schema.ts`: Zod doğrulama kuralları (URL, bilinmeyen değişken, başlık adı, JSON gövde).
- `src/lib/request.ts`: `resolveRequest()` (değişkenleri doldurur) ve `sendRequest()` (fetch + süre ölçümü + iptal/zaman aşımı).
- `src/lib/curlImport.ts`: kendi yazdığım küçük kabuk ayrıştırıcı ve cURL okuyucu.
- `src/lib/url.ts`, `variables.ts`, `snippets.ts`, `history.ts`, `format.ts`: saf TypeScript, React'ten bağımsız, hepsinin testi var.

## İlginç teknik kararlar
1. **Tek Zod şeması iki iş görüyor.** Form tipleri `z.infer` ile şemadan çıkıyor; aynı şema localStorage'dan okunan veriyi de doğruluyor. Bozuk veya eski kayıt uygulamayı çökertmiyor, varsayılana dönüyor.
2. **Doğrulama gönderilecek hali kontrol ediyor.** Şema `requestSchema(vars)` ile değişkenlere göre kuruluyor; önce `{{değişken}}`ler dolduruluyor, sonra URL/JSON kontrol ediliyor. Değişken eklenince şema yeniden kuruluyor ve hata hemen kalkıyor.
3. **İptal ve zaman aşımı tek AbortController.** Bir bayrak ikisini ayırıyor; kullanıcıya "iptal edildi" ya da "zaman aşımı" diye doğru mesaj çıkıyor. Yeni istek başladıysa eski cevabın ekrana yazması engelleniyor (yarış durumu).
4. **Geçmişe "taslak" kaydediliyor**, doldurulmuş URL değil. Böylece `baseUrl` değişse de eski istek yeni adrese gider.

## Mülakatta sorulabilecekler
**1. Neden React Hook Form, neden kendi `useState` formun değil?**
RHF alanları kontrolsüz (uncontrolled) tutuyor, her tuşta tüm form yeniden çizilmiyor. `useFieldArray` dinamik satırları (ekle/sil) anahtarlarıyla yönetiyor, `zodResolver` ile doğrulamayı tek şemaya bağlıyorum. Hata hangi sekmedeyse `handleSubmit`'in hata geri çağrısında o sekmeyi açıyorum.

**2. (React) `useEffect` ile URL ve parametreleri senkronlasaydın ne olurdu?**
İki effect birbirini tetikleyip döngüye girebilir, kullanıcı yazarken URL "düzeltilip" imleç kayabilirdi. Bunun yerine senkronu olay anında yapıyorum: URL yazılınca parametreler, parametre değişince URL güncelleniyor (`register(..., { onChange })`). Effect, dış sistemle senkron için; kullanıcı olayına tepki olay işleyicide olmalı.

**3. Tarayıcıdan bazı API'ler neden çalışmıyor? (CORS)**
Tarayıcı, sunucu `Access-Control-Allow-Origin` ile izin vermezse cevabı JavaScript'e vermiyor; fetch sadece genel bir `TypeError` atıyor. Bu yüzden hata ekranında olası nedenleri yazıyorum ve isteği cURL olarak dışa aktarma imkânı veriyorum; terminalde CORS yok. Aynı nedenle sadece sunucunun açtığı cevap başlıkları görünüyor.
