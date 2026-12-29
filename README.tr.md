# Devre

[English](README.md)

Tarayıcıda çalışan elektrik devresi simülasyonu. Sade HTML, CSS ve JavaScript; derleme adımı ve bağımlılık yok.

![Mantık kapısı devresi: anahtar kapalı, LED yanıyor, panelde doğruluk tablosu](docs/desktop-tr.png)

- Pil, güç kaynağı, anahtar, buton, direnç, ayarlı direnç, LED, ampul, motor ve mantık kapıları
- Her parçada voltaj ve akım, tellerde akımla hızlanan noktalar
- Kısa devre, ters LED, yanan parça gibi durumlar için anlaşılır açıklamalar
- Çözümü devreyi çalıştırarak denetleyen görevler ve hazır devreler
- Alana not düşmek için etiketler, parçalara isim verme
- Devreyi içinde taşıyan paylaşma linkleri, hesap ve sunucu gerekmez
- Telefon, fare ve klavye desteği; Türkçe ve İngilizce

<img src="docs/mobile-tr.png" alt="Telefonda bir görev: ayarlı dirençle LED akımını ayarlama" width="280">

## Çalıştırma

```bash
npm start      # http://localhost:4310 (Python 3 gerekir)
npm test       # hesap motoru testleri
npm run zip    # dist/devre.zip: kökünde index.html olan tkfn paketi
```

ES modülleri kullanıldığı için `index.html` dosyasını doğrudan açmak çalışmaz, bir HTTP sunucusu gerekir.

## Yapı

- `js/engine/`: düğüm analizi. `solver.js` parçaları bilmez, `circuit.js` belgeyi elemanlara çevirir ve ipuçlarını üretir.
- `js/parts/`: her parçanın uçları, elemanları, sınırları, ayarları ve çizimi.
- `js/editor/`: belge ve geçmiş (`store`), SVG çizimi (`view`), işaretçi ve klavye (`input`), tel yolu (`route`).
- `js/lessons/`: hazır devreler ve görevler (her görevin `check` işlevi çözümü denetler). `lang/`: metinler.

Yeni parça: `js/parts/` altına dosyasını ekle, `js/parts/index.js` içinde kaydet, `lang/` dosyalarına `part.*` ve `about.*` metinlerini yaz.

## Paylaşma linki

Devre, URL'de `#d=` sonrasında durur; backend yoktur ve bu kısım sunucuya gönderilmez. Biçim `js/editor/share.js` içinde. Yayınlanmış linkler bozulmasın diye biçim değişirse yeni bir harf ver, eskisini okumaya devam et. Linkten ve depodan gelen veri `normalize` işlevinden geçmeden kullanılmamalı.

## Kabuller

- Kaynak iç direnci 0,5 Ω, tel ve kapalı anahtar 0,01 Ω. Kısa devre de böylece hesaplanabilir.
- LED: renge göre 20 mA'de 2,0–3,2 V. 27 mA üstünde uyarır, 60 mA üstünde yanar.
- Ampul: 6 V, 0,5 W, sabit dirençli (gerçekte ısındıkça direnci artar). 1,25 W üstünde patlar.
- Motor: sabit 60 Ω yük; hızı voltajla orantılı, 18 V üstünde yanar.
- Mantık kapısı: 2-15 V ile beslenir, eşik beslemenin yarısı, çıkış direnci 50 Ω, girişler içeriden 100 kΩ ile − ucuna bağlı. Gecikme yok; geri beslemeli devrelerde kapılar sırayla güncellenir.
- Akım yönü + uçtan − uca gösterilir. Yalnızca doğru akım, zamana bağlı davranış yok.

## tkfn

Oyun iframe'i `allow-scripts allow-same-origin` ile çalışır: `alert`, `confirm`, indirme ve yeni pencere kullanma. Dış ağ isteği de yapma.

## Lisans

[MIT](LICENSE)
