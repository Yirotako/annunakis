-- =====================  DATOS DE PRUEBA (is_test = true)  =====================
-- NO son productos reales ni ventas reales. Sin fotos. Para borrarlos:
--   delete from products where is_test;   delete from categories where slug in ('test-snapback','test-trucker');
insert into categories (name, slug) values ('Snapback (PRUEBA)','test-snapback'), ('Trucker (PRUEBA)','test-trucker') on conflict do nothing;

with c as (select id, slug from categories where slug in ('test-snapback','test-trucker')),
p as (
  insert into products (name, slug, description, price, compare_at_price, brand, model, cap_type, fit_type, category_id, is_published, is_featured, is_new, is_on_sale, is_bestseller, sales_count, is_test)
  select * from (values
    ('[PRUEBA] Gorra Snapback Negra','prueba-snapback-negra','Producto de prueba.',350,null::numeric,'Marca Demo','S-01','Snapback','Ajustable',(select id from c where slug='test-snapback'),true,true,true,false,false,0,true),
    ('[PRUEBA] Gorra Trucker Beige','prueba-trucker-beige','Producto de prueba.',320,420::numeric,'Marca Demo','T-02','Trucker','Ajustable',(select id from c where slug='test-trucker'),true,true,false,true,false,0,true),
    ('[PRUEBA] Gorra Curva Café','prueba-curva-cafe','Producto de prueba.',299,null::numeric,'Otra Marca','C-03','Dad hat','Ajustable',(select id from c where slug='test-snapback'),true,false,true,false,true,5,true),
    ('[PRUEBA] Gorra Agotada','prueba-agotada','Producto de prueba agotado.',380,null::numeric,'Otra Marca','A-04','Snapback','Ajustable',(select id from c where slug='test-trucker'),true,false,false,false,false,0,true)
  ) as t(name,slug,description,price,compare_at_price,brand,model,cap_type,fit_type,category_id,is_published,is_featured,is_new,is_on_sale,is_bestseller,sales_count,is_test)
  on conflict (slug) do nothing
  returning id, slug
)
insert into product_variants (product_id, color, color_hex, stock)
select id, v.color, v.hex, case when slug='prueba-agotada' then 0 else v.stock end
from p, (values ('Negro','#111111',10),('Beige','#D8C8A8',2)) as v(color,hex,stock);
