-- Curated system prompt templates. Variables use {{snake_case}} placeholders.
-- These are configuration, not user data, so they ship as a migration.

insert into public.prompt_templates (user_id, title, description, category, template, variables, tags, visibility) values
(null, 'Instagram launch carousel',
 'A five-slide carousel outline that introduces a new product.',
 'social',
 'Write a five-slide Instagram carousel announcing {{product}} for {{audience}}. Slide 1 is a scroll-stopping hook, slides 2–4 each cover one benefit, slide 5 is a call to action to {{call_to_action}}. Keep each slide under 25 words and use a {{tone}} tone.',
 array['product', 'audience', 'call_to_action', 'tone'], array['instagram', 'launch', 'carousel'], 'system'),

(null, 'LinkedIn thought-leadership post',
 'A credible, story-led post that positions a founder or brand as an expert.',
 'social',
 'Write a LinkedIn post of 150–220 words about {{topic}} from the perspective of {{author_role}}. Open with a specific, surprising observation, share one concrete lesson, and end with a question that invites {{audience}} to comment. No hashtags in the body; add up to three at the end.',
 array['topic', 'author_role', 'audience'], array['linkedin', 'b2b'], 'system'),

(null, 'Search ad variations',
 'Responsive search ad headlines and descriptions within character limits.',
 'advertising',
 'Create 8 Google search ad headlines (max 30 characters each) and 4 descriptions (max 90 characters each) for {{product}}. Target keyword: {{keyword}}. Unique selling point: {{usp}}. Include the keyword in at least three headlines.',
 array['product', 'keyword', 'usp'], array['google-ads', 'ppc'], 'system'),

(null, 'Problem–agitate–solve ad',
 'Short-form ad copy using the PAS framework.',
 'advertising',
 'Write three short ad variations for {{product}} using the problem–agitate–solve framework. The audience is {{audience}} and their main frustration is {{pain_point}}. Each variation: one-line hook, two sentences of body, one CTA.',
 array['product', 'audience', 'pain_point'], array['pas', 'paid-social'], 'system'),

(null, 'E-commerce product description',
 'A benefit-led description with scannable bullet points.',
 'product',
 'Write a product description for {{product_name}}. Key features: {{features}}. Ideal customer: {{audience}}. Structure: a two-sentence benefit-led intro, five bullet points (benefit first, feature second), and one closing line that reduces purchase anxiety.',
 array['product_name', 'features', 'audience'], array['ecommerce', 'copywriting'], 'system'),

(null, 'Welcome email',
 'First email after sign-up that drives one key action.',
 'email',
 'Write a welcome email for new {{brand}} subscribers. Goal: get them to {{first_action}}. Include three subject line options (under 45 characters), a preview text, and a body under 140 words with a single clear button label.',
 array['brand', 'first_action'], array['onboarding', 'lifecycle'], 'system'),

(null, 'Brand voice guide',
 'Turn a few adjectives into practical voice rules.',
 'brand',
 'Create a brand voice guide for {{brand}}, a {{industry}} brand whose personality is {{personality}}. Provide: a one-paragraph voice summary, four "we are / we are not" pairs, five words we use, five words we avoid, and two example rewrites of a generic sentence.',
 array['brand', 'industry', 'personality'], array['voice', 'guidelines'], 'system'),

(null, 'Campaign moodboard brief',
 'A creative direction brief a designer can work from.',
 'creative',
 'Write a moodboard brief for a {{campaign_theme}} campaign aimed at {{audience}}. Describe colour palette, typography mood, photography style, textures, and three reference scene descriptions. Note two things the visuals must avoid.',
 array['campaign_theme', 'audience'], array['art-direction', 'moodboard'], 'system'),

(null, 'Product hero shot prompt',
 'An image-generation prompt for a clean product hero image.',
 'image',
 'Product photograph of {{product}} on {{surface}}, {{lighting}} lighting, shallow depth of field, {{color_palette}} colour palette, minimal composition with negative space on the left for text, ultra-detailed, commercial advertising style.',
 array['product', 'surface', 'lighting', 'color_palette'], array['product-photo', 'hero'], 'system'),

(null, 'SEO blog outline',
 'An outline structured around search intent.',
 'seo',
 'Create an SEO blog outline targeting the keyword "{{keyword}}" for {{audience}}. Include a title under 60 characters, a meta description under 155 characters, H2/H3 structure covering search intent, three FAQ questions, and internal link suggestions to {{related_page}}.',
 array['keyword', 'audience', 'related_page'], array['blog', 'outline'], 'system');
