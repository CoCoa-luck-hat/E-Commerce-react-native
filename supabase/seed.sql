-- VELA STUDIO Seed Data (Store Settings, Categories, Banners, Coupons, 14 Products & Variants)

INSERT INTO public.store_settings (
  id, store_name, standard_shipping_fee, express_shipping_fee,
  free_shipping_threshold, promptpay_expiry_minutes, vat_included,
  promptpay_id, promptpay_account_name,
  contact_line_url, contact_phone, contact_email
)
VALUES (
  1, 'VELA STUDIO', 40, 70, 1000, 15, TRUE,
  '0986020470', 'VELA STUDIO',
  'https://line.me/R/ti/p/@velastudio', '098-602-0470', 'care@velastudio.th'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.categories (id, name, slug, image_url, sort_order, is_active) VALUES
  ('cat-women', 'เสื้อผ้าผู้หญิง', 'women', 'https://images.unsplash.com/photo-1485968579580-b6d095142e6e?auto=format&fit=crop&w=600&q=80', 1, TRUE),
  ('cat-men', 'เสื้อผ้าผู้ชาย', 'men', 'https://images.unsplash.com/photo-1516826957135-700dedea698c?auto=format&fit=crop&w=600&q=80', 2, TRUE),
  ('cat-bags', 'กระเป๋า', 'bags', 'https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=600&q=80', 3, TRUE),
  ('cat-shoes', 'รองเท้า', 'shoes', 'https://images.unsplash.com/photo-1549298916-b41d501d3772?auto=format&fit=crop&w=600&q=80', 4, TRUE),
  ('cat-accessories', 'แอ็กเซสซอรี', 'accessories', 'https://images.unsplash.com/photo-1523170335258-f5ed11844a49?auto=format&fit=crop&w=600&q=80', 5, TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.banners (id, title, subtitle, badge_text, image_url, target_category_slug, sort_order, is_active) VALUES
  ('ban-01', E'AUTUMN LINEN\nESSENTIALS', 'คอลเลกชันผ้าลินินทอละเอียด ใส่สบายรับอากาศเมืองไทย', 'NEW COLLECTION', 'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=1200&q=85', 'women', 1, TRUE),
  ('ban-02', E'EVERYDAY\nLEATHER CARRY', 'กระเป๋าหนังและแคนวาสมินิมอล จุครบทั้งวันทำงาน', 'BEST SELLERS', 'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=1200&q=85', 'bags', 2, TRUE),
  ('ban-03', E'MID-SEASON\nUP TO 30% OFF', 'ใส่โค้ด WELCOME10 ลดเพิ่ม 10% พร้อมส่งฟรีเมื่อครบ ฿1,000', 'FLASH OFFER', 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1200&q=85', NULL, 3, TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.coupons (id, code, title, discount_type, discount_value, min_spend, max_discount, usage_limit, used_count, expires_at, is_active) VALUES
  ('cpn-welcome10', 'WELCOME10', 'ลด 10% สำหรับสมาชิก (สูงสุด ฿300)', 'percent', 10, 500, 300, 500, 0, NOW() + INTERVAL '180 days', TRUE),
  ('cpn-save100', 'SAVE100', 'ลดทันที ฿100 เมื่อช้อปครบ ฿800', 'fixed', 100, 800, NULL, 300, 0, NOW() + INTERVAL '180 days', TRUE),
  ('cpn-freeship', 'FREESHIP', 'ส่วนลดค่าจัดส่ง ฿40 ไม่มีขั้นต่ำ', 'fixed', 40, 0, NULL, 1000, 0, NOW() + INTERVAL '180 days', TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.products (
  id, category_id, name, slug, description, care_instructions, size_guide_type,
  base_price, compare_at_price, images, is_featured, is_flash_sale, flash_sale_ends_at, sold_count, rating_avg, rating_count
) VALUES
  ('prod-01', 'cat-women', 'เสื้อเชิ้ตลินินทรงหลวม Relaxed Linen Shirt', 'relaxed-linen-shirt',
   'เสื้อเชิ้ตผ้าลินินแท้ผสมคอตตอน ระบายอากาศดีเยี่ยม ทรงหลวมพอดีตัวพร้อมกระดุมเปลือกหอยธรรมชาติ',
   'ซักเครื่องโหมดถนอมผ้าด้วยน้ำเย็น รีดด้วยไฟปานกลางด้านใน', 'tops',
   1290, 1590, ARRAY['https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=900&q=85', 'https://images.unsplash.com/photo-1598033129183-c4f50c736f10?auto=format&fit=crop&w=900&q=85'],
   TRUE, TRUE, NOW() + INTERVAL '7 days', 184, 4.9, 2),
  ('prod-02', 'cat-women', 'กางเกงขายาวเอวสูงจีบหน้า Wide Pleated Trousers', 'wide-pleated-trousers',
   'กางเกงทรงกระบอกใหญ่จับจีบหน้า เก็บทรงสวยพรางสะโพก เนื้อผ้าทิ้งตัวไม่ยับง่าย',
   'ซักน้ำเย็นและแขวนตากในที่ร่ม ห้ามใช้น้ำยาฟอกขาว', 'bottoms',
   1490, 1790, ARRAY['https://images.unsplash.com/photo-1594633312681-425c7b97ccd1?auto=format&fit=crop&w=900&q=85', 'https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=900&q=85'],
   TRUE, FALSE, NULL, 142, 4.8, 1),
  ('prod-03', 'cat-women', 'เบลเซอร์ทรงโอเวอร์ไซส์ Structured Wool-Blend Blazer', 'structured-oversized-blazer',
   'เบลเซอร์ทรงเรียบคมสไตล์มินิมอล มีซับในเต็มตัวพร้อมกระเป๋าข้างใช้งานได้จริง',
   'แนะนำซักแห้งเพื่อคงทรงไหล่และเนื้อผ้า', 'tops',
   2490, 2990, ARRAY['https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=900&q=85'],
   TRUE, TRUE, NOW() + INTERVAL '7 days', 89, 4.9, 1),
  ('prod-04', 'cat-women', 'เสื้อคาร์ดิแกนไหมพรมเนื้อนุ่ม Ribbed Knit Cardigan', 'ribbed-knit-cardigan',
   'คาร์ดิแกนถักลายริบเนื้อนุ่มไม่คันผิว น้ำหนักเบาเหมาะใส่คลุมในออฟฟิศแอร์เย็น',
   'ซักมือด้วยน้ำเย็นและตากแบบวางราบบนผ้าขนหนู', 'tops',
   1190, NULL, ARRAY['https://images.unsplash.com/photo-1434389677669-e08b4cac3105?auto=format&fit=crop&w=900&q=85'],
   FALSE, FALSE, NULL, 112, 4.7, 1),
  ('prod-05', 'cat-men', 'เสื้อยืดคอตตอนหนาพิเศษ Heavyweight Supima Tee', 'heavyweight-supima-tee',
   'เสื้อยืดคอตตอนแท้ 260 GSM อยู่ทรงสวยไม่บางไม่ย้วย ขอบคอทอแน่นพิเศษ',
   'ซักเครื่องน้ำเย็น หลีกเลี่ยงการอบลมร้อนจัด', 'tops',
   690, 890, ARRAY['https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=900&q=85', 'https://images.unsplash.com/photo-1583743814966-8936f5b7be1a?auto=format&fit=crop&w=900&q=85'],
   TRUE, TRUE, NOW() + INTERVAL '7 days', 315, 4.9, 2),
  ('prod-06', 'cat-men', 'เสื้อเชิ้ตออกซ์ฟอร์ดคอจีน Mandarin Oxford Shirt', 'mandarin-oxford-shirt',
   'เสื้อเชิ้ตผ้าออกซ์ฟอร์ดทอแน่นคอจีนสไตล์มินิมอล ตัดเย็บประณีต',
   'ซักน้ำเย็นและสะบัดตาก รีดไฟปานกลาง', 'tops',
   1350, NULL, ARRAY['https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?auto=format&fit=crop&w=900&q=85'],
   FALSE, FALSE, NULL, 98, 4.8, 1),
  ('prod-07', 'cat-men', 'กางเกงชิโน่ทรงตรง Relaxed Twill Chinos', 'relaxed-twill-chinos',
   'กางเกงผ้าทวิลล์คอตตอนผสมสแปนเด็กซ์ยืดหยุ่นเล็กน้อย เคลื่อนไหวคล่องตัว',
   'ซักเครื่องแยกผ้าสีเข้ม รีดไฟปานกลาง', 'bottoms',
   1590, 1890, ARRAY['https://images.unsplash.com/photo-1473966968600-fa801b869a1a?auto=format&fit=crop&w=900&q=85'],
   TRUE, FALSE, NULL, 127, 4.7, 1),
  ('prod-08', 'cat-men', 'แจ็คเก็ตผ้าฝ้ายทวิลล์ Minimal Utility Overshirt', 'minimal-utility-overshirt',
   'แจ็คเก็ตเชิ้ตผ้าฝ้ายทวิลล์น้ำหนักกลางพร้อมกระเป๋าอกคู่ ทรงกล่องร่วมสมัย',
   'ซักน้ำเย็น แขวนตากในที่ร่ม', 'tops',
   1890, NULL, ARRAY['https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=900&q=85'],
   FALSE, FALSE, NULL, 64, 4.8, 1),
  ('prod-09', 'cat-bags', 'กระเป๋าโท้ทผ้าแคนวาสหนา Heavy Canvas Work Tote', 'heavy-canvas-work-tote',
   'กระเป๋าโท้ทผ้าแคนวาส 16 ออนซ์ ใส่โน้ตบุ๊กขนาด 15 นิ้วได้สบาย มีตัวล็อกแม่เหล็กซ่อนด้านใน',
   'เช็ดทำความสะอาดเฉพาะจุดด้วยผ้าชุบน้ำหมาดๆ', 'bags',
   1450, 1750, ARRAY['https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=900&q=85', 'https://images.unsplash.com/photo-1544816155-12df9643f363?auto=format&fit=crop&w=900&q=85'],
   TRUE, TRUE, NOW() + INTERVAL '7 days', 203, 4.9, 1),
  ('prod-10', 'cat-bags', 'กระเป๋าสะพายข้างหนังวีแกน Soft Crossbody Pouch', 'soft-crossbody-pouch',
   'กระเป๋าสะพายข้างทรงมินิมอลหนังวีแกนเนื้อนุ่ม สายปรับความยาวได้หลายระดับ',
   'เช็ดด้วยผ้านุ่มแห้ง เก็บในถุงผ้าเมื่อไม่ใช้งาน', 'bags',
   1790, NULL, ARRAY['https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=900&q=85'],
   TRUE, FALSE, NULL, 118, 4.8, 1),
  ('prod-11', 'cat-shoes', 'สนีกเกอร์หนังสีขาวคลาสสิก Court Minimal Sneakers', 'court-minimal-sneakers',
   'รองเท้าสนีกเกอร์หนังผิวเรียบดีไซน์ไร้โลโก้ พื้นยางยืดหยุ่นเดินสบายได้ตลอดวัน',
   'เช็ดทำความสะอาดด้วยผ้าหมาดและครีมบำรุงหนัง', 'shoes',
   2690, 3190, ARRAY['https://images.unsplash.com/photo-1549298916-b41d501d3772?auto=format&fit=crop&w=900&q=85'],
   TRUE, TRUE, NOW() + INTERVAL '7 days', 156, 4.9, 1),
  ('prod-12', 'cat-shoes', 'รองเท้าโลฟเฟอร์หนังนิ่ม Penny Leather Loafers', 'penny-leather-loafers',
   'รองเท้าโลฟเฟอร์หัวมนทรงคลาสสิก บุพื้นนุ่มพิเศษไม่กัดเท้า',
   'หลีกเลี่ยงการลุยน้ำจัด ใช้แปรงขนนุ่มทำความสะอาด', 'shoes',
   2890, NULL, ARRAY['https://images.unsplash.com/photo-1614252369475-531eba835eb1?auto=format&fit=crop&w=900&q=85'],
   FALSE, FALSE, NULL, 73, 4.8, 1),
  ('prod-13', 'cat-accessories', 'แว่นกันแดดกรอบอะซิเตต Acetate Studio Sunglasses', 'acetate-studio-sunglasses',
   'แว่นกันแดดกรอบอะซิเตตน้ำหนักเบา เลนส์กรองแสง UV400 พร้อมกล่องหนังแข็ง',
   'เช็ดเลนส์ด้วยผ้าไมโครไฟเบอร์ เก็บในกล่องเมื่อไม่สวมใส่', 'accessories',
   1290, 1590, ARRAY['https://images.unsplash.com/photo-1511499767150-a48a237f0083?auto=format&fit=crop&w=900&q=85'],
   TRUE, FALSE, NULL, 134, 4.9, 1),
  ('prod-14', 'cat-accessories', 'หมวกแก๊ปผ้าคอตตอนฟอก Washed Cotton Twill Cap', 'washed-cotton-twill-cap',
   'หมวกแก๊ปทรง 6 ชิ้นผ้าคอตตอนฟอกสีนุ่มนวล สายปรับขนาดหัวเข็มขัดโลหะด้าน',
   'ซักมือเบาๆ ด้วยน้ำสบู่อ่อน ตากในที่ร่ม', 'accessories',
   590, NULL, ARRAY['https://images.unsplash.com/photo-1588850561407-ed78c282e89b?auto=format&fit=crop&w=900&q=85'],
   FALSE, FALSE, NULL, 221, 4.8, 1)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.product_variants (id, product_id, sku, color_name, color_hex, size, price, stock) VALUES
  ('var-01-iv-s', 'prod-01', 'VL-SH01-IV-S', 'ขาวครีม Ivory', '#F3EFE6', 'S', 1290, 12),
  ('var-01-iv-m', 'prod-01', 'VL-SH01-IV-M', 'ขาวครีม Ivory', '#F3EFE6', 'M', 1290, 15),
  ('var-01-iv-l', 'prod-01', 'VL-SH01-IV-L', 'ขาวครีม Ivory', '#F3EFE6', 'L', 1290, 4),
  ('var-01-sg-m', 'prod-01', 'VL-SH01-SG-M', 'เขียวเสจ Sage', '#8A9A84', 'M', 1290, 9),
  ('var-01-bk-m', 'prod-01', 'VL-SH01-BK-M', 'ดำชาร์โคล', '#252422', 'M', 1290, 7),
  ('var-02-bg-s', 'prod-02', 'VL-PT02-BG-S', 'เบจ Warm Sand', '#D4C5B3', 'S', 1490, 10),
  ('var-02-bg-m', 'prod-02', 'VL-PT02-BG-M', 'เบจ Warm Sand', '#D4C5B3', 'M', 1490, 14),
  ('var-02-bk-s', 'prod-02', 'VL-PT02-BK-S', 'ดำ Jet Black', '#181818', 'S', 1490, 8),
  ('var-02-bk-m', 'prod-02', 'VL-PT02-BK-M', 'ดำ Jet Black', '#181818', 'M', 1490, 3),
  ('var-03-tp-s', 'prod-03', 'VL-BZ03-TP-S', 'น้ำตาลเทา Taupe', '#9E8F82', 'S', 2490, 6),
  ('var-03-tp-m', 'prod-03', 'VL-BZ03-TP-M', 'น้ำตาลเทา Taupe', '#9E8F82', 'M', 2490, 5),
  ('var-03-bk-m', 'prod-03', 'VL-BZ03-BK-M', 'ดำ Charcoal', '#1F1F1F', 'M', 2490, 9),
  ('var-04-cr-s', 'prod-04', 'VL-CD04-CR-S', 'ครีม Oat Milk', '#EDE6D8', 'S', 1190, 11),
  ('var-04-cr-m', 'prod-04', 'VL-CD04-CR-M', 'ครีม Oat Milk', '#EDE6D8', 'M', 1190, 13),
  ('var-04-br-m', 'prod-04', 'VL-CD04-BR-M', 'น้ำตาลเอสเพรสโซ', '#5C4332', 'M', 1190, 6),
  ('var-05-wh-m', 'prod-05', 'VL-TS05-WH-M', 'ขาว Chalk White', '#F7F6F2', 'M', 690, 25),
  ('var-05-wh-l', 'prod-05', 'VL-TS05-WH-L', 'ขาว Chalk White', '#F7F6F2', 'L', 690, 20),
  ('var-05-bk-m', 'prod-05', 'VL-TS05-BK-M', 'ดำ Obsidian', '#181817', 'M', 690, 18),
  ('var-05-bk-l', 'prod-05', 'VL-TS05-BK-L', 'ดำ Obsidian', '#181817', 'L', 690, 14),
  ('var-05-ol-xl', 'prod-05', 'VL-TS05-OL-XL', 'เขียวโอลีฟ', '#55604A', 'XL', 690, 4),
  ('var-06-wh-m', 'prod-06', 'VL-OX06-WH-M', 'ขาว Soft White', '#F4F3EE', 'M', 1350, 10),
  ('var-06-wh-l', 'prod-06', 'VL-OX06-WH-L', 'ขาว Soft White', '#F4F3EE', 'L', 1350, 12),
  ('var-06-nv-l', 'prod-06', 'VL-OX06-NV-L', 'กรมท่า Midnight Navy', '#232F3E', 'L', 1350, 8),
  ('var-07-kh-m', 'prod-07', 'VL-CH07-KH-M', 'กากี Stone Khaki', '#B8A890', 'M', 1590, 9),
  ('var-07-kh-l', 'prod-07', 'VL-CH07-KH-L', 'กากี Stone Khaki', '#B8A890', 'L', 1590, 11),
  ('var-07-ch-l', 'prod-07', 'VL-CH07-CH-L', 'เทาเข้ม Slate', '#434548', 'L', 1590, 5),
  ('var-08-ol-m', 'prod-08', 'VL-JK08-OL-M', 'เขียวเข้ม Forest', '#3A4638', 'M', 1890, 7),
  ('var-08-bk-l', 'prod-08', 'VL-JK08-BK-L', 'ดำ Matte Black', '#1B1B1B', 'L', 1890, 6),
  ('var-09-ec-os', 'prod-09', 'VL-BG09-EC-OS', 'ผ้าดิบ Ecru', '#E9E2D2', 'One Size', 1450, 16),
  ('var-09-bk-os', 'prod-09', 'VL-BG09-BK-OS', 'ดำ Jet Black', '#1C1C1B', 'One Size', 1450, 12),
  ('var-09-br-os', 'prod-09', 'VL-BG09-BR-OS', 'น้ำตาลโกโก้', '#6F4E37', 'One Size', 1450, 2),
  ('var-10-bk-os', 'prod-10', 'VL-BG10-BK-OS', 'ดำ Noir', '#181818', 'One Size', 1790, 10),
  ('var-10-cm-os', 'prod-10', 'VL-BG10-CM-OS', 'คาราเมล Tan', '#B67B4B', 'One Size', 1790, 8),
  ('var-11-wh-38', 'prod-11', 'VL-SH11-WH-38', 'ขาว Off-White', '#F2EFEA', 'EU 38', 2690, 7),
  ('var-11-wh-40', 'prod-11', 'VL-SH11-WH-40', 'ขาว Off-White', '#F2EFEA', 'EU 40', 2690, 9),
  ('var-11-wh-42', 'prod-11', 'VL-SH11-WH-42', 'ขาว Off-White', '#F2EFEA', 'EU 42', 2690, 6),
  ('var-11-wh-43', 'prod-11', 'VL-SH11-WH-43', 'ขาว Off-White', '#F2EFEA', 'EU 43', 2690, 3),
  ('var-12-bk-38', 'prod-12', 'VL-LF12-BK-38', 'ดำ Polished Black', '#171717', 'EU 38', 2890, 5),
  ('var-12-bk-40', 'prod-12', 'VL-LF12-BK-40', 'ดำ Polished Black', '#171717', 'EU 40', 2890, 7),
  ('var-12-br-41', 'prod-12', 'VL-LF12-BR-41', 'น้ำตาลเข้ม Espresso', '#4A3222', 'EU 41', 2890, 4),
  ('var-13-tt-os', 'prod-13', 'VL-SG13-TT-OS', 'ลายกระ Tortoise', '#7A4F2B', 'One Size', 1290, 14),
  ('var-13-bk-os', 'prod-13', 'VL-SG13-BK-OS', 'ดำเงา Gloss Black', '#151515', 'One Size', 1290, 18),
  ('var-14-bg-os', 'prod-14', 'VL-CP14-BG-OS', 'ครีมเบจ Stone', '#D8CFC2', 'One Size', 590, 22),
  ('var-14-nv-os', 'prod-14', 'VL-CP14-NV-OS', 'กรมท่า Washed Navy', '#2C3A4A', 'One Size', 590, 19),
  ('var-14-ch-os', 'prod-14', 'VL-CP14-CH-OS', 'เทาชาร์โคล', '#3F4042', 'One Size', 590, 4)
ON CONFLICT (id) DO NOTHING;
