// IGDB'den PS4 ve PS5 oyunlarını çekip Supabase'teki "games" tablosuna yazar.
// GitHub Actions her gece çalıştırır. Elle kontrol edilmiş (checked = true) oyunların
// etiketlerine dokunmaz, sadece kapak, özet, platform, popülerlik gibi bilgilerini günceller.

const env = process.env;
const CID = env.TWITCH_CLIENT_ID;
const CSECRET = env.TWITCH_CLIENT_SECRET;
const SK = env.SUPABASE_SECRET_KEY;
const SB = (env.SUPABASE_URL || "").replace(/\/rest\/v1\/?$/, "").replace(/\/$/, "");

if (!CID || !CSECRET || !SK || !SB) {
  console.error("Eksik ayar: GitHub > Settings > Secrets bölümüne TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET ve SUPABASE_SECRET_KEY eklenmeli.");
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PS = { 48: "PS4", 167: "PS5" };

// IGDB tür adları -> Türkçe
const GENRE = {
  "Adventure": "Macera",
  "Role-playing (RPG)": "RPG",
  "Shooter": "Nişancı",
  "Platform": "Platform",
  "Puzzle": "Bulmaca",
  "Racing": "Yarış",
  "Sport": "Spor",
  "Fighting": "Dövüş",
  "Strategy": "Strateji",
  "Real Time Strategy (RTS)": "Strateji",
  "Turn-based strategy (TBS)": "Strateji",
  "Tactical": "Strateji",
  "Simulator": "Simülasyon",
  "Indie": "Bağımsız",
  "Arcade": "Arcade",
  "Hack and slash/Beat 'em up": "Aksiyon",
  "Music": "Müzik",
  "Quiz/Trivia": "Bilgi yarışması",
  "Card & Board Game": "Kart ve kutu oyunu",
  "Point-and-click": "Macera",
  "Visual Novel": "Görsel roman",
  "MOBA": "MOBA",
};

function parsePegi(s) {
  s = String(s || "").toLowerCase();
  if (/18|eighteen/.test(s)) return 18;
  if (/16|sixteen/.test(s)) return 16;
  if (/12|twelve/.test(s)) return 12;
  if (/(^|\D)7(\D|$)|seven/.test(s)) return 7;
  if (/(^|\D)3(\D|$)|three/.test(s)) return 3;
  return null;
}

const norm = (s) => String(s).toLowerCase().replace(/[’'`]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

async function getToken() {
  const url = `https://id.twitch.tv/oauth2/token?client_id=${encodeURIComponent(CID)}&client_secret=${encodeURIComponent(CSECRET)}&grant_type=client_credentials`;
  const r = await fetch(url, { method: "POST" });
  if (!r.ok) throw new Error(`Twitch anahtarı alınamadı (${r.status}). Client ID / Secret doğru mu? ${await r.text()}`);
  return (await r.json()).access_token;
}

async function igdb(endpoint, body, token) {
  for (let i = 0; i < 5; i++) {
    const r = await fetch(`https://api.igdb.com/v4/${endpoint}`, {
      method: "POST",
      headers: { "Client-ID": CID, Authorization: `Bearer ${token}`, "Content-Type": "text/plain" },
      body,
    });
    if (r.status === 429) { await sleep(1500); continue; }
    const text = await r.text();
    if (!r.ok) { const e = new Error(`IGDB ${endpoint} ${r.status}: ${text}`); e.status = r.status; throw e; }
    await sleep(280); // saniyede en fazla 4 istek
    return JSON.parse(text);
  }
  throw new Error(`IGDB ${endpoint}: çok fazla istek, sonra tekrar dene.`);
}

async function sb(path, opt = {}) {
  const r = await fetch(`${SB}/rest/v1/${path}`, {
    ...opt,
    headers: { apikey: SK, "Content-Type": "application/json", ...(opt.headers || {}) },
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`Supabase ${path.split("?")[0]} ${r.status}: ${text}`);
  return text ? JSON.parse(text) : null;
}

const MM = "multiplayer_modes.platform,multiplayer_modes.splitscreen,multiplayer_modes.offlinecoop,multiplayer_modes.offlinecoopmax,multiplayer_modes.offlinemax,multiplayer_modes.onlinecoop,multiplayer_modes.onlinecoopmax,multiplayer_modes.onlinemax,multiplayer_modes.campaigncoop";
const BASE = "name,slug,summary,first_release_date,cover.image_id,genres.name,platforms,total_rating_count";
const FIELD_SETS = [
  `${BASE},${MM},age_ratings.organization,age_ratings.rating_category.rating`,
  `${BASE},${MM}`,
];
const WHERES = [
  "platforms = (48,167) & game_type = (0,8,9,10)",
  "platforms = (48,167) & category = (0,8,9,10)",
];

async function fetchAllGames(token) {
  // Önce hangi alan / filtre biçiminin çalıştığını bul (IGDB zaman zaman alan adlarını değiştiriyor)
  let fields, where;
  outer: for (const f of FIELD_SETS) {
    for (const w of WHERES) {
      try {
        await igdb("games", `fields ${f}; where ${w}; limit 1;`, token);
        fields = f; where = w; break outer;
      } catch (e) {
        if (e.status !== 400) throw e;
        console.log("Bu sorgu biçimi çalışmadı, diğeri deneniyor:", e.message.slice(0, 200));
      }
    }
  }
  if (!fields) throw new Error("IGDB sorgusu hiçbir biçimde çalışmadı.");

  const all = [];
  for (let offset = 0; ; offset += 500) {
    const page = await igdb("games", `fields ${fields}; where ${where}; sort id asc; limit 500; offset ${offset};`, token);
    all.push(...page);
    console.log(`IGDB: ${all.length} oyun alındı`);
    if (page.length < 500) break;
  }
  return all;
}

async function fetchTimes(ids, token) {
  const hours = new Map();
  try {
    for (let i = 0; i < ids.length; i += 500) {
      const chunk = ids.slice(i, i + 500);
      const rows = await igdb("game_time_to_beats", `fields game_id,hastily,normally; where game_id = (${chunk.join(",")}); limit 500;`, token);
      for (const r of rows) {
        const sec = r.hastily > 0 ? r.hastily : r.normally; // önce ana hikâye süresi
        if (sec > 0) hours.set(r.game_id, Math.max(1, Math.round(sec / 3600)));
      }
    }
    console.log(`Süre bilgisi: ${hours.size} oyun`);
  } catch (e) {
    console.log("Süre bilgisi alınamadı, atlanıyor:", e.message.slice(0, 200));
  }
  return hours;
}

function mapGame(g, hours) {
  const platforms = [...new Set((g.platforms || []).map((p) => PS[p]).filter(Boolean))];
  const genres = [...new Set((g.genres || []).map((x) => GENRE[x.name]).filter(Boolean))];
  let pegi = null;
  for (const a of g.age_ratings || []) {
    if (a.organization === 2) pegi = parsePegi(a.rating_category?.rating) ?? pegi;
  }
  const mm = (g.multiplayer_modes || []).filter((m) => !m.platform || PS[m.platform]);
  let local = Math.max(1, ...mm.map((m) => Math.max(m.offlinecoopmax || 0, m.offlinemax || 0)));
  let online = Math.max(0, ...mm.map((m) => Math.max(m.onlinecoopmax || 0, m.onlinemax || 0)));
  if (local < 2 && mm.some((m) => m.offlinecoop || m.splitscreen)) local = 2;
  if (online < 2 && mm.some((m) => m.onlinecoop)) online = 2;
  const coop = mm.some((m) => m.offlinecoop || m.onlinecoop || m.campaigncoop);
  const multi = mm.length > 0 && (local >= 2 || online >= 2);

  const basic = {
    igdb_id: g.id,
    name: g.name,
    slug: g.slug || null,
    summary: g.summary || null,
    cover_url: g.cover?.image_id ? `https://images.igdb.com/igdb/image/upload/t_cover_big/${g.cover.image_id}.jpg` : null,
    release_year: g.first_release_date ? new Date(g.first_release_date * 1000).getUTCFullYear() : null,
    platforms,
    popularity: g.total_rating_count || 0,
    updated_at: new Date().toISOString(),
  };
  const known = mm.length > 0; // IGDB'de çok oyunculu bilgisi yoksa "bilinmiyor" (boş) bırak
  const auto = {
    genres,
    pegi,
    local_players: known ? local : null,
    online_players: known ? online : null,
    split_screen: mm.some((m) => m.splitscreen),
    kid_friendly: pegi !== null && pegi <= 7 && local >= 2,
    couple: coop && multi,
    competitive: !coop && multi,
    hours: hours.get(g.id) ?? null,
  };
  return { basic, auto };
}

async function upsert(rows, label) {
  for (let i = 0; i < rows.length; i += 500) {
    await sb("games?on_conflict=igdb_id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(rows.slice(i, i + 500)),
    });
    console.log(`Supabase (${label}): ${Math.min(i + 500, rows.length)}/${rows.length} yazıldı`);
  }
}

async function main() {
  const token = await getToken();
  const games = (await fetchAllGames(token)).filter((g) => (g.platforms || []).some((p) => PS[p]));
  games.sort((a, b) => (b.total_rating_count || 0) - (a.total_rating_count || 0));

  // 1) Elle girilmiş, henüz IGDB numarası olmayan oyunları isimden eşleştir
  const loose = await sb("games?select=id,name&igdb_id=is.null");
  const byName = new Map(loose.map((r) => [norm(r.name), r.id]));
  for (const g of games) {
    const id = byName.get(norm(g.name));
    if (id) {
      await sb(`games?id=eq.${id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ igdb_id: g.id }) });
      byName.delete(norm(g.name));
      console.log(`Eşleşti: ${g.name}`);
    }
  }
  if (byName.size) console.log("IGDB'de eşleşmeyen elle girilmiş oyunlar:", [...byName.keys()].join(", "));

  // 2) Elle ya da AI ile etiketlenmiş oyunların etiketlerine dokunma
  const checked = new Set();
  for (let from = 0; ; from += 1000) {
    const rows = await sb(`games?select=igdb_id&or=(checked.is.true,tag_source.not.is.null)&igdb_id=not.is.null`, { headers: { Range: `${from}-${from + 999}` } });
    rows.forEach((r) => checked.add(r.igdb_id));
    if (rows.length < 1000) break;
  }

  const hours = await fetchTimes(games.map((g) => g.id), token);
  const onlyBasic = [], full = [];
  for (const g of games) {
    const { basic, auto } = mapGame(g, hours);
    if (checked.has(g.id)) onlyBasic.push(basic); else full.push({ ...basic, ...auto });
  }
  await upsert(onlyBasic, "kontrol edilmiş");
  await upsert(full, "otomatik etiketli");
  console.log(`Bitti: ${games.length} oyun işlendi (${onlyBasic.length} kontrol edilmiş, ${full.length} otomatik).`);
}

main().catch((e) => { console.error("HATA:", e.message); process.exit(1); });
