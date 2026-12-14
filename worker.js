const SHEET_ID = "1qJbi6SEXOH7k8F7Wxo4xzPufZZrBzuSbnfRLD3fFypw";
export default {
  async fetch(req) {
    const u = new URL(req.url);
    const sheet = u.searchParams.get("sheet") || "الترتيب";
    const target = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheet)}`;
    const r = await fetch(target, { cf: { cacheTtl: 20, cacheEverything: true } });
    const body = await r.text();
    return new Response(body, {
      status: r.status,
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "access-control-allow-origin": "*",
        "cache-control": "public, max-age=20"
      }
    });
  }
};
