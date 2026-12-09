# Ne Oynasak?

PlayStation (PS4/PS5) oyunlarını kimle oynanacağına, bölünmüş ekrana, zorluğa, online/offline olmasına, yaşa ve süreye göre filtreleyen site.

- `public/` : sitenin kendisi (Cloudflare'de yayınlanır)
- `scripts/igdb-import.mjs` : IGDB'den oyunları çekip Supabase'e yazan program
- `.github/workflows/igdb-import.yml` : bu programı her gece otomatik çalıştırır
- `wrangler.jsonc` : Cloudflare ayarı

Oyun verileri IGDB.com kaynaklıdır.
