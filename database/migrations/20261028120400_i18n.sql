-- VYRA AI — bilingual support (English / Turkish).
--   1. New users get the interface language they signed up in as their profile locale.
--   2. Curated Turkish prompt templates alongside the English ones.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_locale text := coalesce(new.raw_user_meta_data ->> 'locale', 'en');
begin
  insert into public.profiles (id, email, display_name, locale)
  values (
    new.id,
    new.email,
    nullif(left(trim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 80), ''),
    case when v_locale in ('en', 'tr') then v_locale else 'en' end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

insert into public.prompt_templates (user_id, title, description, category, template, variables, language, tags, visibility) values
(null, 'Instagram lansman karuseli',
 'Yeni bir ürünü tanıtan beş slaytlık karusel taslağı.',
 'social',
 '{{audience}} için {{product}} ürününü duyuran beş slaytlık bir Instagram karuseli yaz. 1. slayt kaydırmayı durduran bir kanca olsun, 2–4. slaytların her biri tek bir faydayı anlatsın, 5. slayt {{call_to_action}} için harekete geçirsin. Her slayt 25 kelimeyi geçmesin ve {{tone}} bir ton kullan.',
 array['product', 'audience', 'call_to_action', 'tone'], 'Turkish', array['instagram', 'lansman', 'karusel'], 'system'),

(null, 'LinkedIn uzmanlık gönderisi',
 'Kurucuyu veya markayı uzman olarak konumlayan, hikâyeye dayalı güvenilir bir gönderi.',
 'social',
 '{{author_role}} bakış açısından {{topic}} hakkında 150–220 kelimelik bir LinkedIn gönderisi yaz. Somut ve şaşırtıcı bir gözlemle aç, tek bir net ders paylaş ve {{audience}} kitlesini yorum yapmaya davet eden bir soruyla bitir. Metnin içinde hashtag kullanma; sona en fazla üç tane ekle.',
 array['topic', 'author_role', 'audience'], 'Turkish', array['linkedin', 'b2b'], 'system'),

(null, 'Arama ağı reklam varyasyonları',
 'Karakter sınırlarına uyan duyarlı arama reklamı başlıkları ve açıklamaları.',
 'advertising',
 '{{product}} için 8 Google arama reklamı başlığı (her biri en fazla 30 karakter) ve 4 açıklama (her biri en fazla 90 karakter) yaz. Hedef anahtar kelime: {{keyword}}. Benzersiz satış önerisi: {{usp}}. Anahtar kelimeyi en az üç başlıkta kullan.',
 array['product', 'keyword', 'usp'], 'Turkish', array['google-ads', 'ppc'], 'system'),

(null, 'Sorun–ajite et–çöz reklamı',
 'PAS çerçevesiyle kısa reklam metni.',
 'advertising',
 '{{product}} için sorun–ajite et–çöz çerçevesini kullanarak üç kısa reklam varyasyonu yaz. Kitle {{audience}}, en büyük sıkıntıları {{pain_point}}. Her varyasyon: tek satırlık kanca, iki cümlelik gövde, bir harekete geçirici mesaj.',
 array['product', 'audience', 'pain_point'], 'Turkish', array['pas', 'sosyal-reklam'], 'system'),

(null, 'E-ticaret ürün açıklaması',
 'Taranabilir maddelerle fayda odaklı bir açıklama.',
 'product',
 '{{product_name}} için bir ürün açıklaması yaz. Öne çıkan özellikler: {{features}}. İdeal müşteri: {{audience}}. Yapı: fayda odaklı iki cümlelik giriş, beş madde (önce fayda, sonra özellik) ve satın alma kaygısını azaltan tek bir kapanış cümlesi.',
 array['product_name', 'features', 'audience'], 'Turkish', array['e-ticaret', 'metin-yazarligi'], 'system'),

(null, 'Hoş geldin e-postası',
 'Kayıttan sonraki ilk e-posta; tek bir önemli eyleme yönlendirir.',
 'email',
 '{{brand}} abonelerine yeni katılanlar için bir hoş geldin e-postası yaz. Amaç: {{first_action}} yapmalarını sağlamak. 45 karakterin altında üç konu satırı seçeneği, bir önizleme metni ve tek bir net düğme etiketi içeren 140 kelimeyi geçmeyen bir gövde ekle.',
 array['brand', 'first_action'], 'Turkish', array['karsilama', 'yasam-dongusu'], 'system'),

(null, 'Marka sesi rehberi',
 'Birkaç sıfatı uygulanabilir ses kurallarına dönüştürün.',
 'brand',
 'Kişiliği {{personality}} olan, {{industry}} sektöründeki {{brand}} markası için bir marka sesi rehberi oluştur. Şunları ver: bir paragraflık ses özeti, dört "biziz / değiliz" çifti, kullandığımız beş kelime, kaçındığımız beş kelime ve sıradan bir cümlenin iki örnek yeniden yazımı.',
 array['brand', 'industry', 'personality'], 'Turkish', array['ses-tonu', 'kilavuz'], 'system'),

(null, 'Kampanya moodboard brief''i',
 'Bir tasarımcının üzerinde çalışabileceği yaratıcı yön brief''i.',
 'creative',
 '{{audience}} kitlesine yönelik {{campaign_theme}} temalı bir kampanya için moodboard brief''i yaz. Renk paletini, tipografi havasını, fotoğraf stilini, dokuları ve üç referans sahne tanımını anlat. Görsellerin kaçınması gereken iki şeyi belirt.',
 array['campaign_theme', 'audience'], 'Turkish', array['sanat-yonetimi', 'moodboard'], 'system'),

(null, 'Ürün vitrin görseli prompt''u',
 'Sade bir ürün vitrin görseli için görsel üretim prompt''u. Görsel modelleri İngilizce prompt''larla daha iyi çalışır; değişkenleri İngilizce doldurmanız önerilir.',
 'image',
 'Product photograph of {{product}} on {{surface}}, {{lighting}} lighting, shallow depth of field, {{color_palette}} colour palette, minimal composition with negative space on the left for text, ultra-detailed, commercial advertising style.',
 array['product', 'surface', 'lighting', 'color_palette'], 'Turkish', array['urun-fotografi', 'vitrin'], 'system'),

(null, 'SEO blog taslağı',
 'Arama niyetine göre yapılandırılmış bir taslak.',
 'seo',
 '{{audience}} için "{{keyword}}" anahtar kelimesini hedefleyen bir SEO blog taslağı oluştur. 60 karakterin altında bir başlık, 155 karakterin altında bir meta açıklama, arama niyetini kapsayan H2/H3 yapısı, üç SSS sorusu ve {{related_page}} sayfasına iç bağlantı önerileri ekle.',
 array['keyword', 'audience', 'related_page'], 'Turkish', array['blog', 'taslak'], 'system');
