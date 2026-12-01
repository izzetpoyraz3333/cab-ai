# Cab Ai — Render'da yayınlama rehberi

Render, projeyi GitHub'dan çekip kendi Linux sunucusunda derler ve çalıştırır; senin bilgisayarında
paket üretmen gerekmez. Bu rehber **ücretsiz plan** içindir.

> **Önemli:** Render'ın ücretsiz planında **kalıcı disk yoktur** — uygulama her yeniden başladığında
> (ya da 15 dakika boşta kalıp uyuyunca) diskteki her şey silinir. Bu yüzden veritabanı dışarıda
> tutulur (ücretsiz **Neon PostgreSQL**) ve yüklenen fotoğraflar da o veritabanına kaydedilir.
> Böylece hiçbir veri kaybolmaz.

---

## 1. Ücretsiz PostgreSQL veritabanı (Neon)

1. <https://neon.tech> → ücretsiz hesap aç → **Create project**.
   - Region: **Europe (Frankfurt)** (Render'la aynı bölge, daha hızlı).
2. Proje panelinde **Connect** → bağlantı adresini kopyala.
   - **"Connection pooling" kapalı olsun** (doğrudan bağlantı). Adres şuna benzer:
     `postgresql://kullanici:sifre@ep-xxx.eu-central-1.aws.neon.tech/neondb?sslmode=require`
3. Bu adresi bir yere not et — bir sonraki adımda `DATABASE_URL` olacak. **Kimseyle paylaşma.**

## 2. Render'da servisi oluştur

1. <https://render.com> → GitHub hesabınla giriş yap.
2. **New → Blueprint** → bu projenin GitHub deposunu seç.
   Render, depodaki `render.yaml` dosyasını okuyup `cab-ai` adında bir web servisi önerir.
3. İstenen değerleri doldur:

| Değişken | Ne yazılacak |
|---|---|
| `DATABASE_URL` | 1. adımdaki Neon adresi (zorunlu) |
| `INITIAL_ADMIN_EMAIL` | admin olacak e-posta adresin |
| `SMTP_URL` | e-posta ayarın (ör. Gmail: `smtps://adres%40gmail.com:UYGULAMA-SIFRESI@smtp.gmail.com:465`) |
| `MAIL_FROM` | `Cab Ai <adres@gmail.com>` |
| `GEMINI_API_KEY` | Google AI Studio anahtarın |
| `NEXT_PUBLIC_SITE_URL` | **boş bırak** (otomatik `https://cab-ai.onrender.com` olur); kendi alan adını eklersen onu yaz |
| `GOOGLE_CLIENT_ID/SECRET`, Turnstile anahtarları | isteğe bağlı; yoksa boş bırak |

   `APP_SECRET` ve `CRON_SECRET`'ı Render kendisi üretir — ayrıca bir şey yazma.
4. **Apply** → ilk derleme 5–10 dakika sürer. Bittiğinde adres: `https://cab-ai.onrender.com`
   (isim alınmışsa Render sonuna ek koyar; panelde görünür).

Kontrol: `https://SITE-ADRESIN/api/health` → `{"ok":true,...}`

İlk açılışta veritabanı tabloları Neon'da otomatik kurulur.

## 3. İlk yönetici (admin)

1. Sitede `INITIAL_ADMIN_EMAIL` adresiyle **kayıt ol**, e-postaya gelen 6 haneli kodla onayla.
2. Render → servis → **Manual Deploy → Restart service** (ya da Deploy) → hesabın admin olur.
3. Render → **Environment** → `INITIAL_ADMIN_EMAIL`'i sil → Save.
4. `https://SITE-ADRESIN/admin` → iki adımlı doğrulamayı kur (adminler için zorunlu).

## 4. Ücretsiz planın bilmen gerekenleri

- **Uyku:** 15 dakika kimse girmezse servis uyur; sonraki ilk ziyaret **30–60 saniye** bekletir.
  Uyumasın istersen ücretsiz <https://cron-job.org>'da her 10 dakikada bir
  `https://SITE-ADRESIN/api/health` adresini çağıran bir görev kur (aylık 750 saatlik ücretsiz
  süre tek servis için yeter).
- **Bellek:** 512 MB. Proje bu sınıra göre ayarlandı.
- **Neon ücretsiz:** 0,5 GB depolama; veritabanı boştayken birkaç dakikada uyur, ilk sorguda
  ~1 saniyede uyanır.

## 5. Zamanlanmış görevler (isteğe bağlı)

Render'ın cron servisi ücretlidir; ücretsiz <https://cron-job.org> kullan:

- **Haftalık özet e-postası:** Method **POST**, URL `https://SITE-ADRESIN/api/cron/digest`,
  Header `Authorization: Bearer CRON_SECRET_DEGERI` (değeri Render → Environment'ta görürsün).

Yedekler: veritabanı Neon'da durduğu için yedekleme ve geçmişe dönme Neon panelinden yapılır
(Neon → **Branches / Restore**). `POST /api/cron/backup` yalnızca gömülü veritabanı içindir.

## 6. Kendi alan adın

Render → servis → **Settings → Custom Domains** → alan adını ekle, DNS'te gösterilen kaydı gir.
Sonra **Environment**'ta `NEXT_PUBLIC_SITE_URL=https://alan-adin.com` yap ve yeniden deploy et
(adres derlemeye gömülür). Google ile giriş kullanıyorsan Google Cloud'da yönlendirme adresini
`https://alan-adin.com/api/auth/google/callback` olarak güncelle.

## 7. Güncelleme

GitHub'a her `git push`'ta Render otomatik yeniden derler ve yayınlar (`autoDeploy`).
Veritabanı değişiklikleri (migration'lar) açılışta kendiliğinden uygulanır.

## 8. Sorun giderme

| Belirti | Çözüm |
|---|---|
| Derleme "out of memory" ile duruyor | Render → Manual Deploy → **Clear build cache & deploy**. |
| `/api/health` → `"ok": false` | `DATABASE_URL` yanlış ya da pooled bağlantı: Neon'da pooling'i kapatıp adresi yeniden kopyala. |
| Kayıt kodu gelmiyor | `SMTP_URL` / `MAIL_FROM` kontrol et; Gmail için "Uygulama şifresi" gerekir. |
| Site çok geç açılıyor | Ücretsiz planda uyku — 4. adımdaki cron-job.org çözümü. |
| Log'ları görmek | Render → servis → **Logs**. |

Durum sayfası: `https://SITE-ADRESIN/status`
