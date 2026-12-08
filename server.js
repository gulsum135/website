"use strict";

const { createServer } = require("node:http");
const { randomUUID } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { DatabaseSync } = require("node:sqlite");

const db = new DatabaseSync(process.env.KAMPUS_DB || join(__dirname, "kampus.sqlite"));
db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS etkinlikler (
        id TEXT PRIMARY KEY, ad TEXT NOT NULL, kategori TEXT NOT NULL,
        tarih TEXT NOT NULL, konum TEXT NOT NULL, kapasite INTEGER NOT NULL CHECK(kapasite >= 0),
        tema TEXT NOT NULL, simge TEXT NOT NULL, aciklama TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS kayitlar (
        etkinlik_id TEXT NOT NULL REFERENCES etkinlikler(id),
        ziyaretci TEXT NOT NULL,
        PRIMARY KEY (etkinlik_id, ziyaretci)
    );
    CREATE TABLE IF NOT EXISTS ayarlar (ad TEXT PRIMARY KEY);
`);

function islem(yap) {
    db.exec("BEGIN IMMEDIATE");
    try {
        const sonuc = yap();
        db.exec("COMMIT");
        return sonuc;
    } catch (hata) {
        db.exec("ROLLBACK");
        throw hata;
    }
}

islem(() => {
    if (!db.prepare("INSERT OR IGNORE INTO ayarlar VALUES ('ornek-veri-v1')").run().changes) return;
    const ekle = db.prepare("INSERT INTO etkinlikler VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
    ekle.run("robotik", "Robotik Atölyesi", "Atölye", "2026-12-15", "Mühendislik Fakültesi, Atölye 1",
        12, "atolye", "🤖", "Takım hâlinde bir robot prototipi kur ve sensörlerle parkurda dene.");
    ekle.run("kariyer", "Kariyer Sohbetleri", "Seminer", "2026-12-17", "Rektörlük Konferans Salonu",
        30, "seminer", "🎙️", "Mezunlarla staj başvurularını ve ilk iş deneyimini konuş.");
    ekle.run("kosu", "Kampüs Koşusu", "Spor", "2026-12-19", "Kampüs Stadyumu",
        45, "spor", "👟", "Kampüs içindeki üç kilometrelik rotayı kendi temponda tamamla.");
    ekle.run("fotograf", "Fotoğraf Atölyesi", "Atölye", "2026-12-19", "Öğrenci Merkezi",
        1, "atolye", "📷", "Kadrajı, ışığı ve perspektifi uygulamalı olarak keşfet.");
    db.prepare("INSERT INTO kayitlar VALUES (?, ?)").run("fotograf", "ornek-katilimci");
});

const sorgu = `
    SELECT e.*, e.kapasite - COUNT(k.ziyaretci) AS kalanYer,
           MAX(CASE WHEN k.ziyaretci = ? THEN 1 ELSE 0 END) AS kayitli
    FROM etkinlikler e LEFT JOIN kayitlar k ON k.etkinlik_id = e.id
`;
const listele = db.prepare(sorgu + " GROUP BY e.id ORDER BY e.tarih, e.ad");
const bul = db.prepare(sorgu + " WHERE e.id = ? GROUP BY e.id");
const ayirt = db.prepare("INSERT INTO kayitlar VALUES (?, ?)");
const iptal = db.prepare("DELETE FROM kayitlar WHERE etkinlik_id = ? AND ziyaretci = ?");

const dosyalar = {
    "/": ["index.html", "text/html"],
    "/index.html": ["index.html", "text/html"],
    "/etkinlik.html": ["etkinlik.html", "text/html"],
    "/robotik.webp": ["robotik.webp", "image/webp"],
    "/kampus-logo.png": ["kampus-logo.png", "image/png"],
    "/etkinlikler.webp": ["etkinlikler.webp", "image/webp"],
    "/style.css": ["style.css", "text/css"],
    "/index.js": ["index.js", "text/javascript"]
};

function cevap(res, durum, veri) {
    res.writeHead(durum, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    res.end(JSON.stringify(veri));
}

const sunucu = createServer((req, res) => {
    try {
        const yol = new URL(req.url, "http://localhost").pathname;
        if (req.method === "GET" && Object.hasOwn(dosyalar, yol)) {
            const [ad, tur] = dosyalar[yol];
            res.writeHead(200, { "Content-Type": tur.startsWith("image/") ? tur : tur + "; charset=utf-8" });
            return res.end(readFileSync(join(__dirname, ad)));
        }

        const eslesme = /^\/api\/etkinlikler\/([a-z]+)(\/kayit)?$/.exec(yol);
        if (yol !== "/api/etkinlikler" && !eslesme) {
            return cevap(res, 404, { hata: "Sayfa bulunamadı." });
        }

        const cookie = /(?:^|;\s*)kampus=([a-f0-9-]{36})(?:;|$)/.exec(req.headers.cookie || "");
        const ziyaretci = cookie?.[1] || randomUUID();
        if (!cookie) {
            res.setHeader("Set-Cookie", `kampus=${ziyaretci}; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000`);
        }

        if (yol === "/api/etkinlikler" && req.method === "GET") {
            return cevap(res, 200, listele.all(ziyaretci));
        }
        const [, id, kayitYolu] = eslesme || [];
        if (id && !kayitYolu && req.method === "GET") {
            const etkinlik = bul.get(ziyaretci, id);
            return etkinlik ? cevap(res, 200, etkinlik) : cevap(res, 404, { hata: "Etkinlik bulunamadı." });
        }

        if (!kayitYolu || !["POST", "DELETE"].includes(req.method)) {
            return cevap(res, 405, { hata: "İşlem desteklenmiyor." });
        }
        if (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`) {
            return cevap(res, 403, { hata: "İstek bu siteden gelmelidir." });
        }

        const [durum, veri] = islem(() => {
            const etkinlik = bul.get(ziyaretci, id);
            if (!etkinlik) return [404, { hata: "Etkinlik bulunamadı." }];
            if (req.method === "DELETE") {
                iptal.run(id, ziyaretci);
            } else if (!etkinlik.kayitli) {
                if (etkinlik.kalanYer <= 0) return [409, { hata: "Etkinliğin kontenjanı doldu." }];
                ayirt.run(id, ziyaretci);
            }
            return [200, bul.get(ziyaretci, id)];
        });
        return cevap(res, durum, veri);
    } catch (hata) {
        console.error(hata);
        cevap(res, 500, { hata: "Sunucu işlemi tamamlayamadı." });
    }
});

sunucu.listen(Number(process.env.PORT || 3000), "127.0.0.1", () => {
    console.log(`Kampüs Etkinlik: http://localhost:${sunucu.address().port}`);
});
