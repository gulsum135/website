const etkinlikler = [
    { id: "robotik", ad: "Robotik Atölyesi", kategori: "Atölye", tarih: "2026-12-15",
      konum: "Mühendislik Fakültesi, Atölye 1", kalanYer: 12, tema: "atolye", simge: "🤖",
      aciklama: "Takım hâlinde bir robot prototipi kur ve sensörlerle basit bir parkurda dene. Başlangıç seviyesine uygundur." },
    { id: "kariyer", ad: "Kariyer Sohbetleri", kategori: "Seminer", tarih: "2026-12-17",
      konum: "Rektörlük Konferans Salonu", kalanYer: 30, tema: "seminer", simge: "🎙️",
      aciklama: "Mezunlarla staj başvurularını, ilk iş deneyimini ve kariyer seçeneklerini konuş." },
    { id: "kosu", ad: "Kampüs Koşusu", kategori: "Spor", tarih: "2026-12-19",
      konum: "Kampüs Stadyumu", kalanYer: 45, tema: "spor", simge: "👟",
      aciklama: "Kampüs içindeki üç kilometrelik rotayı kendi temponda tamamla. Buluşma noktası stadyum girişi." },
    { id: "fotograf", ad: "Fotoğraf Atölyesi", kategori: "Atölye", tarih: "2026-12-19",
      konum: "Öğrenci Merkezi", kalanYer: 0, tema: "atolye", simge: "📷",
      aciklama: "Telefonla fotoğraf çekerken kadrajı, ışığı ve perspektifi uygulamalı olarak keşfet." }
];

const depolamaAnahtari = "kampus-etkinlik-kayitlari";
const kayitlar = kayitlariOku();
const arama = document.querySelector("#arama");
const kategori = document.querySelector("#kategori");
const tarih = document.querySelector("#tarih");
const etkinlikListesi = document.querySelector("#etkinlik-listesi");
const kayitListesi = document.querySelector("#kayit-listesi");
const kartSablonu = document.querySelector("#kart-sablonu");
const detay = document.querySelector("#etkinlik-detayi");
const kayitDugmesi = document.querySelector("#kayit-ol");
const bildirim = document.querySelector("#bildirim");
let secilenEtkinlik = null;

function kayitlariOku() {
    try {
        const veri = JSON.parse(localStorage.getItem(depolamaAnahtari));
        if (Array.isArray(veri)) {
            return new Set(veri.filter((id) => etkinlikler.some((etkinlik) =>
                etkinlik.id === id && etkinlik.kalanYer > 0)));
        }
    } catch {
        // Tarayıcı depolaması erişilemiyorsa sayfa boş listeyle açılır.
    }
    return new Set();
}

function kayitlariSakla(mesaj) {
    try {
        localStorage.setItem(depolamaAnahtari, JSON.stringify([...kayitlar]));
        bildirim.textContent = mesaj;
    } catch {
        bildirim.textContent = mesaj + " Tarayıcı depolaması kullanılamadığı için değişiklik bu oturumda geçerli.";
    }
    listeleriGoster();
}

function kalanYerHesapla(etkinlik) {
    return etkinlik.kalanYer - Number(kayitlar.has(etkinlik.id));
}

function tarihiYaz(tarihDegeri) {
    const [yil, ay, gun] = tarihDegeri.split("-").map(Number);
    return new Intl.DateTimeFormat("tr-TR", { dateStyle: "long" })
        .format(new Date(yil, ay - 1, gun));
}

function kapagiAyarla(kapak, etkinlik) {
    kapak.dataset.tema = etkinlik.tema;
    kapak.textContent = etkinlik.simge;
}

function kartOlustur(etkinlik, kayitGorunumu) {
    const kart = kartSablonu.content.cloneNode(true);
    kapagiAyarla(kart.querySelector(".kapak"), etkinlik);
    kart.querySelector(".etiket").textContent = etkinlik.kategori;
    kart.querySelector("h2").textContent = etkinlik.ad;
    kart.querySelector(".kart-tarih").textContent = tarihiYaz(etkinlik.tarih);
    kart.querySelector(".kart-konum").textContent = etkinlik.konum;

    const yer = kalanYerHesapla(etkinlik);
    kart.querySelector(".kart-yer").textContent = kayitGorunumu
        ? "Kaydın var"
        : yer > 0 ? `${yer} yer kaldı` : "Kontenjan dolu";

    const dugme = kart.querySelector("button");
    dugme.dataset.id = etkinlik.id;
    dugme.textContent = kayitGorunumu ? "Kaydı iptal et" : "Detayı gör";
    dugme.setAttribute("aria-label", `${etkinlik.ad} — ${dugme.textContent}`);
    dugme.addEventListener("click", () => {
        if (kayitGorunumu) {
            kayitlar.delete(etkinlik.id);
            kayitlariSakla(`${etkinlik.ad} kaydın iptal edildi.`);
            (kayitListesi.querySelector("button") || document.querySelector("#kayit-baglanti")).focus();
        } else {
            detayiAc(etkinlik);
        }
    });
    return kart;
}

function listeyiDoldur(liste, ogeler, bosMesaj, kayitGorunumu = false) {
    liste.replaceChildren();
    if (ogeler.length === 0) {
        const mesaj = document.createElement("p");
        mesaj.className = "bos";
        mesaj.textContent = bosMesaj;
        liste.append(mesaj);
        return;
    }
    ogeler.forEach((etkinlik) => liste.append(kartOlustur(etkinlik, kayitGorunumu)));
}

function listeleriGoster() {
    const sorgu = arama.value.trim().toLocaleLowerCase("tr");
    const sonuclar = etkinlikler.filter((etkinlik) =>
        etkinlik.ad.toLocaleLowerCase("tr").includes(sorgu)
        && (!kategori.value || etkinlik.kategori === kategori.value)
        && (!tarih.value || etkinlik.tarih === tarih.value));

    document.querySelector("#sonuc-sayisi").textContent = `${sonuclar.length} etkinlik`;
    document.querySelector("#kayit-sayisi").textContent = kayitlar.size;
    listeyiDoldur(etkinlikListesi, sonuclar, "Filtrelere uyan etkinlik bulunamadı.");
    listeyiDoldur(kayitListesi, etkinlikler.filter((etkinlik) => kayitlar.has(etkinlik.id)),
        "Henüz bir etkinliğe kayıt olmadın.", true);
}

function detayiAc(etkinlik) {
    secilenEtkinlik = etkinlik;
    kapagiAyarla(document.querySelector("#detay-kapak"), etkinlik);
    document.querySelector("#detay-baslik").textContent = etkinlik.ad;
    document.querySelector("#detay-kategori").textContent = etkinlik.kategori;
    document.querySelector("#detay-aciklama").textContent = etkinlik.aciklama;
    document.querySelector("#detay-tarih").textContent = tarihiYaz(etkinlik.tarih);
    document.querySelector("#detay-konum").textContent = etkinlik.konum;

    const yer = kalanYerHesapla(etkinlik);
    const kayitli = kayitlar.has(etkinlik.id);
    document.querySelector("#detay-yer").textContent = yer > 0 ? `${yer} yer kaldı` : "Kontenjan dolu";
    kayitDugmesi.disabled = kayitli || yer <= 0;
    kayitDugmesi.textContent = kayitli ? "Kaydın var" : yer <= 0 ? "Kontenjan dolu" : "Kayıt ol";
    detay.showModal();
}

kayitDugmesi.addEventListener("click", () => {
    const etkinlik = secilenEtkinlik;
    if (!etkinlik || kayitlar.has(etkinlik.id) || kalanYerHesapla(etkinlik) <= 0) return;

    kayitlar.add(etkinlik.id);
    kayitlariSakla(`${etkinlik.ad} için kaydın oluşturuldu.`);
    detay.close();
    etkinlikListesi.querySelector(`button[data-id="${etkinlik.id}"]`)?.focus();
});

function gorunumuSec() {
    const kayitAcik = location.hash === "#kayitlarim";
    document.querySelector("#etkinlikler").hidden = kayitAcik;
    document.querySelector("#kayitlarim").hidden = !kayitAcik;
    document.querySelector("#etkinlik-baglanti").removeAttribute("aria-current");
    document.querySelector("#kayit-baglanti").removeAttribute("aria-current");
    document.querySelector(kayitAcik ? "#kayit-baglanti" : "#etkinlik-baglanti")
        .setAttribute("aria-current", "page");
}

arama.addEventListener("input", listeleriGoster);
kategori.addEventListener("change", listeleriGoster);
tarih.addEventListener("change", listeleriGoster);

document.querySelector("#temizle").addEventListener("click", () => {
    arama.value = "";
    kategori.value = "";
    tarih.value = "";
    listeleriGoster();
    arama.focus();
});

window.addEventListener("hashchange", gorunumuSec);
gorunumuSec();
listeleriGoster();
