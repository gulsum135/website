"use strict";

const sec = (secici) => document.querySelector(secici);
const bildirim = sec("#bildirim");

async function api(yol, method = "GET") {
    const yanit = await fetch(yol, { method, cache: "no-store" });
    const veri = await yanit.json();
    if (!yanit.ok) throw new Error(veri.hata);
    return veri;
}

function tarihYaz(deger) {
    const [yil, ay, gun] = deger.split("-").map(Number);
    return new Intl.DateTimeFormat("tr-TR", { dateStyle: "long" }).format(new Date(yil, ay - 1, gun));
}

function kapakDoldur(kapak, etkinlik) {
    kapak.dataset.tema = etkinlik.tema;
    kapak.dataset.etkinlik = etkinlik.id;
}

function kontenjanYaz(etkinlik) {
    return etkinlik.kalanYer > 0 ? `${etkinlik.kalanYer} yer kaldı` : "Kontenjan dolu";
}

function detayYolu(id) {
    return `/etkinlik.html?id=${encodeURIComponent(id)}`;
}

function listeSayfasi() {
    const arama = sec("#arama");
    const kategori = sec("#kategori");
    const tarih = sec("#tarih");
    const ilkKategori = new URLSearchParams(location.search).get("kategori");
    if ([...kategori.options].some((secenek) => secenek.value === ilkKategori)) {
        kategori.value = ilkKategori;
    }
    let etkinlikler = [];
    let istekSirasi = 0;

    function listeyiYaz(liste, ogeler, bosMesaj) {
        liste.replaceChildren();
        if (!ogeler.length) {
            const mesaj = document.createElement("p");
            mesaj.className = "bos";
            mesaj.textContent = bosMesaj;
            liste.append(mesaj);
        }
        for (const etkinlik of ogeler) {
            const kart = sec("#kart-sablonu").content.cloneNode(true);
            const bul = (secici) => kart.querySelector(secici);
            kapakDoldur(bul(".kapak"), etkinlik);
            bul(".etiket").textContent = etkinlik.kategori;
            bul("h2").textContent = etkinlik.ad;
            bul(".kart-tarih").textContent = tarihYaz(etkinlik.tarih);
            bul(".kart-konum").textContent = etkinlik.konum;
            bul(".kart-yer").textContent = etkinlik.kayitli
                ? `Kaydın var · ${kontenjanYaz(etkinlik)}` : kontenjanYaz(etkinlik);
            const baglanti = bul(".detay-baglanti");
            baglanti.href = detayYolu(etkinlik.id);
            baglanti.setAttribute("aria-label", `${etkinlik.ad} detayını gör`);
            liste.append(kart);
        }
    }

    function goster() {
        const aranan = arama.value.trim().toLocaleLowerCase("tr");
        const sonuc = etkinlikler.filter((etkinlik) =>
            etkinlik.ad.toLocaleLowerCase("tr").includes(aranan)
            && (!kategori.value || etkinlik.kategori === kategori.value)
            && (!tarih.value || etkinlik.tarih === tarih.value));
        const kayitlar = etkinlikler.filter((etkinlik) => etkinlik.kayitli);
        sec("#sonuc-sayisi").textContent = `${sonuc.length} etkinlik`;
        sec("#kayit-sayisi").textContent = kayitlar.length;
        listeyiYaz(sec("#etkinlik-listesi"), sonuc, "Filtrelere uyan etkinlik bulunamadı.");
        listeyiYaz(sec("#kayit-listesi"), kayitlar, "Henüz bir etkinliğe kayıt olmadın.");
    }

    async function yenile() {
        const sira = ++istekSirasi;
        try {
            const veri = await api("/api/etkinlikler");
            if (sira !== istekSirasi) return;
            etkinlikler = veri;
            bildirim.textContent = "";
            goster();
        } catch (hata) {
            if (sira === istekSirasi) bildirim.textContent = hata.message;
        }
    }

    function gorunumuSec() {
        const kayitAcik = location.hash === "#kayitlarim";
        sec("#ana-sayfa").hidden = kayitAcik;
        sec("#kayitlarim").hidden = !kayitAcik;
        sec("#etkinlik-baglanti").removeAttribute("aria-current");
        sec("#kayit-baglanti").removeAttribute("aria-current");
        sec(kayitAcik ? "#kayit-baglanti" : "#etkinlik-baglanti").setAttribute("aria-current", "page");
    }

    arama.addEventListener("input", goster);
    kategori.addEventListener("change", goster);
    tarih.addEventListener("change", goster);
    sec("#temizle").addEventListener("click", () => {
        arama.value = kategori.value = tarih.value = "";
        if (location.search) history.replaceState(null, "", location.pathname + location.hash);
        goster();
        arama.focus();
    });
    window.addEventListener("hashchange", gorunumuSec);
    window.addEventListener("pageshow", yenile);
    gorunumuSec();
    yenile();
}

function detaySayfasi() {
    const id = new URLSearchParams(location.search).get("id") || "";
    const yol = "/api/etkinlikler/" + encodeURIComponent(id);
    const dugme = sec("#kayit-islemi");
    let etkinlik;
    let bekliyor = false;

    function goster(veri) {
        etkinlik = veri;
        document.title = veri.ad + " | Kampüs Etkinlik";
        kapakDoldur(sec("#detay-kapak"), veri);
        sec("#detay-kategori").textContent = veri.kategori;
        sec("#detay-baslik").textContent = veri.ad;
        sec("#detay-aciklama").textContent = veri.aciklama;
        sec("#detay-tarih").textContent = tarihYaz(veri.tarih);
        sec("#detay-konum").textContent = veri.konum;
        sec("#detay-yer").textContent = `${kontenjanYaz(veri)} · Toplam ${veri.kapasite}`;
        dugme.textContent = veri.kayitli ? "Kaydı iptal et" : veri.kalanYer ? "Yer ayırt" : "Kontenjan dolu";
        dugme.disabled = !veri.kayitli && veri.kalanYer <= 0;
        sec("#detay").hidden = false;
    }

    dugme.addEventListener("click", async () => {
        if (bekliyor || !etkinlik) return;
        bekliyor = dugme.disabled = true;
        const iptal = etkinlik.kayitli;
        try {
            goster(await api(yol + "/kayit", iptal ? "DELETE" : "POST"));
            bildirim.textContent = iptal ? "Kaydın iptal edildi." : "Yerin ayrıldı.";
        } catch (hata) {
            bildirim.textContent = hata.message;
            try { goster(await api(yol)); } catch { goster(etkinlik); }
        } finally {
            bekliyor = false;
        }
    });

    async function yenile() {
        if (bekliyor) return;
        try { goster(await api(yol)); } catch (hata) { bildirim.textContent = hata.message; }
    }

    window.addEventListener("pageshow", (olay) => { if (olay.persisted) yenile(); });
    yenile();
}

if (location.protocol === "file:") {
    bildirim.textContent = "Projeyi node server.js ile başlat ve http://localhost:3000 adresini aç.";
} else if (sec("#detay")) {
    detaySayfasi();
} else {
    listeSayfasi();
}
