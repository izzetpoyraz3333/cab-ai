# VYRA AI — cPanel / Plesk kurulum rehberi (SSH gerekmez)

Bu klasör, sunucuda **hiçbir komut çalıştırmadan** çalışacak şekilde hazırlandı:
derleme bilgisayarında yapıldı, gereken her şey (Linux görsel kütüphanesi dahil) içinde.
Veritabanı gömülüdür (PGlite) ve ilk açılışta kendini kurar.

> **Gizlilik:** Bu klasördeki `.env.production` dosyası şifreler içerir. Zip'i kimseyle
> paylaşma; uygulama klasörünü **asla `public_html` içine koyma.**

---

## 0. Gereksinimler

- Panelde **"Setup Node.js App"** (cPanel) ya da **"Node.js"** (Plesk) bölümü
- **Node.js 20.9 veya üstü** (varsa 22'yi seç)
- En az **1 GB RAM** önerilir (veritabanı uygulamanın içinde çalışır)
- Alan adında **SSL (https)** açık olmalı (cPanel → SSL/TLS Status → AutoSSL)

## 1. Klasörleri oluştur (Dosya Yöneticisi)

Ana dizinde (`/home/KULLANICI_ADIN/`), `public_html`'in **dışında** iki klasör aç:

| Klasör | Ne için |
|---|---|
| `vyra-ai` | uygulama (bu zip'in içeriği) |
| `vyra-data` | veritabanı, yüklenen fotoğraflar, yedekler |

`.env.production` içindeki `DATA_DIR` satırı **tam olarak** bu ikinci klasör olmalı,
ör. `DATA_DIR=/home/KULLANICI_ADIN/vyra-data`. Kullanıcı adını cPanel'in sağ panelinde
("Home Directory") görebilirsin.

## 2. Dosyaları yükle

1. Dosya Yöneticisi → `vyra-ai` klasörüne gir → **Upload** → zip'i yükle.
2. Zip'e sağ tıkla → **Extract** → aynı klasöre çıkar. Sonra zip'i silebilirsin.
3. Sağ üstten **Settings → Show Hidden Files** aç: `.next` ve `.env.production` görünmeli.

## 3. Node.js uygulamasını oluştur

cPanel → **Setup Node.js App → Create Application**:

| Alan | Değer |
|---|---|
| Node.js version | 22.x (yoksa 20.x — en az 20.9) |
| Application mode | **Production** |
| Application root | `vyra-ai` |
| Application URL | alan adın (ör. `vyra.com`) |
| Application startup file | **`app.js`** |

**Create**'e bas. *"Run NPM Install" butonuna basma* — gerekli paketler zaten klasörde.
Ardından **Start / Restart**.

Plesk'te: Websites & Domains → **Node.js** → Application Root `vyra-ai`, Document Root
`vyra-ai/public`, Application Startup File `app.js` → **Enable Node.js** → **Restart App**.

## 4. Çalıştığını kontrol et

Tarayıcıda: `https://ALAN-ADIN/api/health` → `{"ok":true, ...}` görmelisin.
Sonra ana sayfayı aç. İlk açılış 10–30 saniye sürebilir (veritabanı kuruluyor).

## 5. Tek süreç ayarı (önemli)

Gömülü veritabanı **tek bir süreçten** açılmalı. Uygulama bunu bir kilit dosyasıyla korur
(ikinci süreç veriyi bozamaz), ama panel ikinci bir süreç başlatırsa o süreç hata verir.
cPanel'in alan adı kök klasöründeki (`public_html` ya da alan adının klasörü) `.htaccess`
dosyasında, panelin eklediği `# DO NOT REMOVE. CLOUDLINUX PASSENGER CONFIGURATION BEGIN`
bloğunun **altına** şunları ekle:

```
PassengerMinInstances 1
PassengerMaxInstancesPerApp 1
```

Sonra uygulamayı Restart et. Hosting bu satırlara izin vermiyorsa (500 hatası), satırları
geri sil ve hosting desteğinden "Node.js uygulamam için en fazla 1 Passenger süreci" iste.

## 6. İlk yönetici (admin)

1. Sitede **`.env.production`'daki `INITIAL_ADMIN_EMAIL`** adresiyle kayıt ol ve
   e-postaya gelen 6 haneli kodla hesabı onayla.
2. Panelden uygulamayı **Restart** et → hesap admin olur.
3. Dosya Yöneticisi'nde `vyra-ai/.env.production`'ı aç, `INITIAL_ADMIN_EMAIL` satırını sil,
   kaydet, uygulamayı tekrar **Restart** et.
4. `https://ALAN-ADIN/admin` → iki adımlı doğrulamayı kurmanı ister (adminler için zorunlu).

## 7. Zamanlanmış görevler (cPanel → Cron Jobs)

`CRON_SECRET` değerini `.env.production`'dan kopyala ve şu iki görevi ekle:

**Günlük yedek** (ör. her gece 03:15):
```
curl -s -X POST -H "Authorization: Bearer CRON_SECRET_BURAYA" https://ALAN-ADIN/api/cron/backup > /dev/null
```
Yedekler `vyra-data/backups/` altına yazılır; son 7 tanesi tutulur (`BACKUP_KEEP`).
Ara sıra bir yedeği bilgisayarına indir (Dosya Yöneticisi → Compress → Download).

**Haftalık özet e-postası** (ör. pazartesi 09:00 — yalnızca açanlara gider):
```
curl -s -X POST -H "Authorization: Bearer CRON_SECRET_BURAYA" https://ALAN-ADIN/api/cron/digest > /dev/null
```

## 8. Güncelleme (yeni sürüm yükleme)

1. Bilgisayarda: `npm run deploy:package` → yeni zip.
2. Panelde uygulamayı **Stop**.
3. `vyra-ai` klasöründe `.env.production` **hariç** her şeyi sil, yeni zip'i yükle ve çıkar
   (zip'teki `.env.production`'ın üzerine yazmasına izin verme — ya da bilgisayardakini
   güncel tut).
4. **Start**. Veritabanı değişiklikleri (migration'lar) açılışta otomatik uygulanır;
   `vyra-data` klasörüne dokunulmaz.

## 9. Yedekten geri yükleme

1. Panelde uygulamayı **Stop**.
2. `vyra-data/pglite` klasörünün adını `pglite-eski` yap.
3. `.env.production`'a ekle: `RESTORE_BACKUP=2026-11-19_03-15-00` (geri dönmek istediğin
   `vyra-data/backups/` altındaki klasörün adı).
4. **Start** → yedek yüklenir (fotoğraflar dahil). Siteyi kontrol et.
5. `RESTORE_BACKUP` satırını sil → **Restart**. Her şey yolundaysa `pglite-eski`'yi silebilirsin.

## 10. Entegrasyonlar

- **Google ile giriş:** Google Cloud Console → OAuth istemcisi → Authorized redirect URI'ye
  `https://ALAN-ADIN/api/auth/google/callback` ekle.
- **Turnstile:** Cloudflare panelinde site anahtarına alan adını ekle. Anahtar değişirse
  zip'i yeniden üret (site anahtarı derlemeye gömülüdür).
- **E-posta:** `SMTP_URL` Gmail ise, Gmail "Uygulama şifresi" gerekir; günlük ~500 e-posta sınırı vardır.
- **Alan adı değişirse:** `NEXT_PUBLIC_SITE_URL`'i güncelle ve **zip'i yeniden üret**.

## 11. Sorun giderme

| Belirti | Çözüm |
|---|---|
| Sayfa açılmıyor / 503 | Panelde uygulamanın **Running** olduğunu ve startup file'ın `app.js` olduğunu kontrol et; panelin gösterdiği log dosyasına bak. |
| `/api/health` → `"ok": false` | `DATA_DIR` yanlış ya da yazılamıyor: klasörün var olduğunu ve yolun tam olduğunu kontrol et. |
| Log'da *"already open in process"* | İkinci süreç başlamış: 5. adımı uygula; Restart et. |
| Kayıt kodu gelmiyor | `SMTP_URL` / `MAIL_FROM` kontrol et; spam klasörüne bak. |
| Görsel yükleme hata veriyor | Zip'i `npm run deploy:package` ile yeniden üret (Linux kütüphanesi otomatik eklenir). |
| Bellek hatası / sık yeniden başlama | Hosting paketinin RAM sınırı düşük olabilir; en az 1 GB önerilir. |
| AI cevap vermiyor | `GEMINI_API_KEY` kontrol et; `https://ALAN-ADIN/status` sayfası AI durumunu gösterir. |

Durum sayfası: `https://ALAN-ADIN/status` — veritabanı, AI ve e-posta durumunu gösterir.
