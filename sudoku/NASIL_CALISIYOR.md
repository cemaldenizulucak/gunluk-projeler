# Sudoku Studio · Nasıl çalışıyor? (mülakat notu)

## Ne yapar?
Dört zorluk seviyesinde, tek çözümü garanti edilmiş Sudoku bulmacaları üretir. Oyuncu rakam ve kalem notu girer; çakışan rakamlar kırmızı olur, yanlış rakamlar sayılır. İpucu düğmesi bir sonraki mantıklı adımı nedeniyle birlikte söyler. "Solve puzzle" geri izleme (backtracking) algoritmasıyla bulmacayı Web Worker içinde çözer. Kullanıcı kendi bulmacasını yazıp ya da yapıştırıp doğrulatabilir. İlerleme, istatistikler ve tema tarayıcıda saklanır; bulmaca link ile paylaşılır.

## Dosyalar ne işe yarar?
- `src/lib/sudoku.ts`: 81 elemanlı dizi modeli, satır/sütun/kutu (27 birim), her hücrenin 20 komşusu, aday rakamlar için 9 bitlik maske, çakışma bulma, metinden okuma.
- `src/lib/solver.ts`: geri izlemeli çözücü (en az seçenekli hücre önce = MRV), çözüm sayma (tekliği kanıtlamak için 2'de durur), sadece "tekli" tekniklerle çözen basit çözücü.
- `src/lib/generator.ts`: tohumlu (seed) rastgele sayı üreteciyle dolu ızgara üretir, sonra tek çözüm bozulmadıkça ipucu siler.
- `src/lib/hints.ts`: önce yanlış rakamı, sonra "buraya tek rakam sığar", sonra "bu rakam bu satırda tek yere gider" adımını bulur.
- `src/lib/game.ts`: tüm oyun kuralları saf bir reducer'da: giriş, notlar, geri al/ileri al, ipucu, kazanma, istatistik, kaydet/yükle.
- `src/lib/worker-client.ts` + `src/workers/solver.worker.ts`: ağır işi arka plana atan köprü (postMessage ↔ Promise).
- `src/components/*`: Board (9×9 ızgara, roving tabindex), NumberPad, Toolbar, EditPanel, StatsCard.

## En ilginç teknik kararlar
1. **Bit maskeleri + MRV.** Her satır/sütun/kutunun kullandığı rakamlar 27 sayıda tutuluyor; "bu hücreye ne sığar" tek bir OR/NOT işlemi. Arama her adımda en az seçenekli hücreyi seçtiği için çıkmazlar erken görünüyor; zor bulmacalar bile 1 ms civarında çözülüyor.
2. **Zorluk = ipucu sayısı + gereken teknik.** Kolay/orta bulmacalar sadece tekli tekniklerle çözülebilmeli (bu aynı zamanda tek çözümü garanti eder); zor/uzman bulmacaların bunu aşması gerekiyor, değilse aynı tohumdan türetilmiş yeni denemeye geçiliyor. Yani her şey deterministik ve linkle paylaşılabilir.
3. **Kurallar React'ten bağımsız bir reducer'da.** Geri al/ileri al anlık görüntü yığını; kazanma anında istatistik tek sefer güncelleniyor. Bu sayede 67 testin çoğu React açmadan çalışıyor. Web Worker'ı olmayan ortamda (testler) aynı iş ana iş parçacığında çalışıyor.

## Mülakatta sorabilecekleri
- **"Neden useReducer, neden useState değil?"** Bir hamle birçok alanı aynı anda değiştiriyor (değer, notlar, hata sayısı, geçmiş, durum). Reducer bunları tek saf fonksiyonda topluyor, test etmesi kolay ve geri al için geçmişi tutmak doğal oluyor.
- **"Web Worker neden gerekli, nasıl haberleşiyor?"** JavaScript tek iş parçacıklı; uzun bir arama arayüzü ve saati dondurur. Worker'a `{id, req}` gönderiyorum, cevap gelince aynı id'li Promise'i çözüyorum. Vite, `new URL('./x.worker.ts', import.meta.url)` görünce worker'ı ayrı dosya olarak paketliyor.
- **"Hücreler neden memo ile sarılı, klavye erişimi nasıl?"** 81 hücre var; `React.memo` sadece prop'u değişen hücrenin yeniden çizilmesini sağlıyor (saat her saniye güncellenirken tahta çizilmiyor). Klavyede "roving tabindex": Tab tahtaya bir kez girer, oklar içinde gezer, her hücrenin ekran okuyucu etiketi var (ör. "Row 1, column 3, 4, incorrect").
