# ArchRuler

Türkiye Planlı Alanlar İmar Yönetmeliği'ne (PAİY) göre deterministik mimari ön kontrol motoru.

## Ne hesaplar
- Çekme mesafeleri ve yapı yaklaşma zarfı (konkav parseller dahil)
- TAKS / KAKS, %30 emsal harici alan
- Yençok (yükseklik sınırı)
- Otopark ve sığınak gereksinimi
- Plan notu şablonları

## Kullanım
- Masaüstündeki **ArchRuler** kısayoluyla açın (sessiz başlatıcı, `http://localhost:4173`).
- Kapatmak için `scripts\stop-archruler.bat`.
- Kod değişince `npm run build` (veya build + başlatma için `npm run start:local`).
- Geliştirme: `npm run dev`. Testler: `npm test`, tip kontrolü: `npm run typecheck`.

## Yedekleme (önemli)
Proje hafızası tarayıcı localStorage'ında, `http://localhost:4173` adresine bağlı tutulur. Düzenli olarak **DIŞA AKTAR** ile `.archruler.json` yedeği alın. Geliştirme sunucusundaki (5173/5174) projeler 4173'e otomatik taşınmaz; dışa/içe aktarma ile taşıyın.

## Mevzuat
Varsayılan değerler kullanıcı tarafından doğrulanmıştır. Yine de sonuçları ada bazlı imar çapıyla teyit edin.

## Lisans
MIT — bkz. [LICENSE](LICENSE).
