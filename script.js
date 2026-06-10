/* =====================================================
SIPATEN PRO V3
SCRIPT.JS FINAL
===================================================== */

/* =========================
KONFIGURASI
========================= */

const API_URL = "https://script.google.com/macros/s/AKfycbyosVLjrYnIFu8K4pdcZiHlb0HFN2gMbi9B5bJ1YUOTz_UBkayXc990h2TdS5jHBHCG/exec";

let DATA_PETAK = [];
let DATA_PEMBAYARAN = [];
let DATA_REKAP = {};
let chartPendapatan = null;

/* =========================
HELPER DOM
========================= */

function $(id) {
    return document.getElementById(id);
}

function getValue(id) {
    const el = $(id);
    return el ? String(el.value || "").trim() : "";
}

function setValue(id, value) {
    const el = $(id);
    if (el) el.value = value || "";
}

function setText(id, value) {
    const el = $(id);
    if (el) el.textContent = value;
}

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function jsArg(value) {
    return JSON.stringify(String(value ?? ""));
}

function toNumber(value) {
    if (typeof value === "number") return value;

    const cleaned = String(value || "")
        .replace(/Rp/gi, "")
        .replace(/\s/g, "")
        .replace(/\./g, "")
        .replace(/,/g, ".")
        .replace(/[^\d.-]/g, "");

    const number = Number(cleaned);
    return isNaN(number) ? 0 : number;
}

function normalizeText(value) {
    return String(value || "").trim();
}

function normalizePetakKey(value) {
    return normalizeText(value).toLowerCase();
}

function formatRupiah(angka) {
    return new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        maximumFractionDigits: 0
    }).format(toNumber(angka));
}

function formatTanggal(value) {
    if (!value) return "-";

    const date = new Date(value);

    if (isNaN(date.getTime())) {
        return value;
    }

    return date.toLocaleDateString("id-ID", {
        day: "2-digit",
        month: "long",
        year: "numeric"
    });
}

function bulanIndonesia(number) {
    const bulan = [
        "",
        "Januari",
        "Februari",
        "Maret",
        "April",
        "Mei",
        "Juni",
        "Juli",
        "Agustus",
        "September",
        "Oktober",
        "November",
        "Desember"
    ];

    return bulan[Number(number)] || "";
}

function getCurrentPeriode() {
    const now = new Date();
    return `${bulanIndonesia(now.getMonth() + 1)} ${now.getFullYear()}`;
}

function sortPetak(a, b) {
    const pa = String(a.petak || "");
    const pb = String(b.petak || "");

    const na = parseInt(pa, 10);
    const nb = parseInt(pb, 10);

    if (!isNaN(na) && !isNaN(nb) && na !== nb) {
        return na - nb;
    }

    return pa.localeCompare(pb, "id", {
        numeric: true,
        sensitivity: "base"
    });
}

/* =========================
LOADING
========================= */

function showLoading() {
    $("loadingOverlay")?.classList.remove("hidden");
}

function hideLoading() {
    $("loadingOverlay")?.classList.add("hidden");
}

/* =========================
TOAST
========================= */

function showToast(message = "") {
    const toast = $("toast");
    const toastText = $("toastText");

    if (!toast || !toastText) return;

    toastText.textContent = message;
    toast.classList.remove("hidden");

    setTimeout(() => {
        toast.classList.add("hidden");
    }, 3000);
}

/* =========================
API
========================= */

async function apiGet(action, params = {}) {
    const query = new URLSearchParams({
        action,
        ...params
    });

    const response = await fetch(`${API_URL}?${query.toString()}`, {
        method: "GET"
    });

    if (!response.ok) {
        throw new Error("Server tidak merespons dengan benar");
    }

    const result = await response.json();

    if (result && result.success === false) {
        throw new Error(result.message || "Permintaan gagal");
    }

    return result;
}

async function apiPost(payload = {}) {
    const response = await fetch(API_URL, {
        method: "POST",
        headers: {
            "Content-Type": "text/plain;charset=utf-8"
        },
        body: JSON.stringify(payload)
    });

    if (!response.ok) {
        throw new Error("Server tidak merespons dengan benar");
    }

    const result = await response.json();

    if (result && result.success === false) {
        throw new Error(result.message || "Permintaan gagal");
    }

    return result;
}

/* =========================
LOGIN
========================= */

async function login() {
    const username = getValue("username");
    const password = getValue("password");

    if (!username || !password) {
        showToast("Username dan password wajib diisi");
        return;
    }

    try {
        showLoading();

        const result = await apiGet("login", {
            username,
            password
        });

        localStorage.setItem("sipaten_login", "true");
        localStorage.setItem("sipaten_user", username);

        if (result.user) {
            localStorage.setItem("sipaten_nama", result.user.nama || username);
            localStorage.setItem("sipaten_role", result.user.role || "USER");
        }

        $("loginPage")?.classList.add("hidden");
        $("app")?.classList.remove("hidden");
        document.querySelector(".footer")?.classList.remove("hidden");

        await refreshSemua();

        showToast("Login berhasil");
    } catch (error) {
        console.error(error);
        showToast(error.message || "Login gagal");
    } finally {
        hideLoading();
    }
}

function logout() {
    if (!confirm("Keluar dari aplikasi?")) return;

    localStorage.removeItem("sipaten_login");
    localStorage.removeItem("sipaten_user");
    localStorage.removeItem("sipaten_nama");
    localStorage.removeItem("sipaten_role");

    location.reload();
}

function cekLogin() {
    const login = localStorage.getItem("sipaten_login");

    if (login === "true") {
        $("loginPage")?.classList.add("hidden");
        $("app")?.classList.remove("hidden");
        document.querySelector(".footer")?.classList.remove("hidden");
        refreshSemua();
    } else {
        $("loginPage")?.classList.remove("hidden");
        $("app")?.classList.add("hidden");
        document.querySelector(".footer")?.classList.add("hidden");
    }
}

/* =========================
NAVIGASI
========================= */

function showPage(pageId) {
    document.querySelectorAll(".page").forEach(page => {
        page.classList.add("hidden");
    });

    $(pageId)?.classList.remove("hidden");

    document.querySelectorAll(".sidebar li").forEach(li => {
        li.classList.remove("active");
    });

    if (window.innerWidth <= 900) {
        document.querySelector(".sidebar")?.classList.remove("show");
    }

    if (pageId === "denahPage") {
        renderDenah();
    }

    if (pageId === "dashboardPage") {
        renderChartPendapatan();
    }
}

function toggleSidebar() {
    document.querySelector(".sidebar")?.classList.toggle("show");
}

/* =========================
DARK MODE
========================= */

function toggleDarkMode() {
    document.body.classList.toggle("dark");

    localStorage.setItem(
        "sipaten_dark",
        document.body.classList.contains("dark")
    );

    renderChartPendapatan();
}

function loadDarkMode() {
    const dark = localStorage.getItem("sipaten_dark");

    if (dark === "true") {
        document.body.classList.add("dark");
    }
}

/* =========================
TANGGAL
========================= */

function loadTanggal() {
    const sekarang = new Date();

    const opsi = {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric"
    };

    setText(
        "tanggalHari",
        sekarang.toLocaleDateString("id-ID", opsi)
    );
}

/* =====================================================
LOAD DATA UTAMA
===================================================== */

async function refreshSemua() {
    await loadData();
}

async function loadData() {
    try {
        showLoading();

        const result = await apiGet("getAll");

        DATA_PETAK = Array.isArray(result.petak) ? result.petak : [];
        DATA_PEMBAYARAN = Array.isArray(result.pembayaran) ? result.pembayaran : [];
        DATA_REKAP = result.rekap || {};

        renderTabelPetak();
        renderRiwayat();
        renderPenunggak();
        renderDenah();
        updateDashboard();
        renderChartPendapatan();

    } catch (error) {
        console.error(error);
        showToast(error.message || "Gagal memuat data");
    } finally {
        hideLoading();
    }
}

async function loadPembayaran() {
    await loadData();
}

/* =====================================================
DASHBOARD
===================================================== */

function updateDashboard() {
    const rekap = buildLocalRekap();

    setText("totalPetak", rekap.totalPetak);
    setText("jumlahTerisi", rekap.terisi);
    setText("jumlahKosong", rekap.kosong);
    setText("jumlahBayar", rekap.membayar);
    setText("jumlahBelum", rekap.belumBayar);
    setText("jumlahTunggak", rekap.menunggak);
    setText("totalPendapatan", formatRupiah(rekap.totalPendapatan));
    setText("pendapatanBulan", formatRupiah(rekap.pendapatanBulanIni));
    setText("occupancyRate", `${rekap.occupancyRate}%`);
}

function buildLocalRekap() {
    if (DATA_REKAP && Object.keys(DATA_REKAP).length > 0) {
        return {
            totalPetak: DATA_REKAP.totalPetak || 0,
            terisi: DATA_REKAP.terisi || 0,
            kosong: DATA_REKAP.kosong || 0,
            membayar: DATA_REKAP.membayar || 0,
            belumBayar: DATA_REKAP.belumBayar || 0,
            menunggak: DATA_REKAP.menunggak || 0,
            totalPendapatan: DATA_REKAP.totalPendapatan || 0,
            pendapatanBulanIni: DATA_REKAP.pendapatanBulanIni || 0,
            occupancyRate: DATA_REKAP.occupancyRate || 0,
            pendapatanBulanan: DATA_REKAP.pendapatanBulanan || {}
        };
    }

    const totalPetak = DATA_PETAK.length;
    const terisi = DATA_PETAK.filter(item => item.status === "Terisi").length;
    const kosong = DATA_PETAK.filter(item => item.status === "Kosong").length;
    const membayar = DATA_PETAK.filter(item => item.statusBayar === "MEMBAYAR").length;
    const belumBayar = DATA_PETAK.filter(item => item.statusBayar === "BELUM BAYAR").length;
    const menunggak = DATA_PETAK.filter(item => item.statusBayar === "MENUNGGAK").length;

    const totalPendapatan = DATA_PEMBAYARAN
        .filter(item => item.status === "MEMBAYAR")
        .reduce((sum, item) => sum + toNumber(item.nominal), 0);

    const now = new Date();
    const bulanIni = now.getMonth() + 1;
    const tahunIni = now.getFullYear();

    const pendapatanBulanIni = DATA_PEMBAYARAN
        .filter(item => {
            return (
                item.status === "MEMBAYAR" &&
                Number(item.bulan) === bulanIni &&
                Number(item.tahun) === tahunIni
            );
        })
        .reduce((sum, item) => sum + toNumber(item.nominal), 0);

    return {
        totalPetak,
        terisi,
        kosong,
        membayar,
        belumBayar,
        menunggak,
        totalPendapatan,
        pendapatanBulanIni,
        occupancyRate: totalPetak > 0 ? Math.round((terisi / totalPetak) * 100) : 0,
        pendapatanBulanan: {}
    };
}

/* =====================================================
CHART PENDAPATAN
===================================================== */

function renderChartPendapatan() {
    const canvas = $("chartPendapatan");
    if (!canvas || typeof Chart === "undefined") return;

    const bulan = [
        "Jan",
        "Feb",
        "Mar",
        "Apr",
        "Mei",
        "Jun",
        "Jul",
        "Agu",
        "Sep",
        "Okt",
        "Nov",
        "Des"
    ];

    const dataBulanan = new Array(12).fill(0);
    const rekap = buildLocalRekap();

    if (rekap.pendapatanBulanan && Object.keys(rekap.pendapatanBulanan).length > 0) {
        for (let i = 1; i <= 12; i++) {
            dataBulanan[i - 1] = toNumber(rekap.pendapatanBulanan[i]);
        }
    } else {
        DATA_PEMBAYARAN.forEach(item => {
            if (item.status !== "MEMBAYAR") return;

            const index = Number(item.bulan || 0) - 1;

            if (index >= 0 && index < 12) {
                dataBulanan[index] += toNumber(item.nominal);
            }
        });
    }

    if (chartPendapatan) {
        chartPendapatan.destroy();
    }

    chartPendapatan = new Chart(canvas, {
        type: "bar",
        data: {
            labels: bulan,
            datasets: [{
                label: "Pendapatan",
                data: dataBulanan
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: true
                },
                tooltip: {
                    callbacks: {
                        label: function (context) {
                            return formatRupiah(context.raw);
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: function (value) {
                            return formatRupiah(value);
                        }
                    }
                }
            }
        }
    });
}

/* =====================================================
DATA PETAK
===================================================== */

function getFilteredPetak() {
    const keyword = getValue("searchPetak").toLowerCase();
    const blok = getValue("filterBlok");
    const status = getValue("filterStatus");

    let data = [...DATA_PETAK];

    if (keyword) {
        data = data.filter(item => {
            return (
                String(item.petak || "").toLowerCase().includes(keyword) ||
                String(item.penyewa || "").toLowerCase().includes(keyword) ||
                String(item.usaha || "").toLowerCase().includes(keyword) ||
                String(item.statusBayar || "").toLowerCase().includes(keyword)
            );
        });
    }

    if (blok) {
        data = data.filter(item => String(item.blok || "") === blok);
    }

    if (status) {
        data = data.filter(item => String(item.status || "") === status);
    }

    return data.sort(sortPetak);
}

function renderTabelPetak() {
    const tbody = $("tabelPetak");
    if (!tbody) return;

    const data = getFilteredPetak();

    tbody.innerHTML = "";

    if (data.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7" class="text-center">
                    Tidak ada data
                </td>
            </tr>
        `;
        return;
    }

    data.forEach(item => {
        tbody.innerHTML += `
            <tr>
                <td>${escapeHtml(item.petak)}</td>
                <td>${escapeHtml(item.blok)}</td>
                <td>${escapeHtml(item.lantai)}</td>
                <td>${escapeHtml(item.penyewa || "-")}</td>
                <td>${escapeHtml(item.usaha || "-")}</td>
                <td>
                    ${renderBadgeStatusPetak(item.status)}
                    ${renderBadgeStatusBayar(item.statusBayar)}
                </td>
                <td>
                    <button type="button" class="btn-mini" onclick='editPetak(${jsArg(item.id)})'>
                        Edit
                    </button>
                    <button type="button" class="btn-mini btn-danger" onclick='hapusPetak(${jsArg(item.id)})'>
                        Hapus
                    </button>
                    <button type="button" class="btn-mini btn-info" onclick='lihatDetail(${jsArg(item.id)})'>
                        Detail
                    </button>
                </td>
            </tr>
        `;
    });
}

function renderBadgeStatusPetak(status) {
    if (status === "Terisi") {
        return `<span class="badge-lunas">Terisi</span>`;
    }

    return `<span class="badge-info">Kosong</span>`;
}

function renderBadgeStatusBayar(statusBayar) {
    if (statusBayar === "MEMBAYAR") {
        return `<span class="badge-lunas">Membayar</span>`;
    }

    if (statusBayar === "MENUNGGAK") {
        return `<span class="badge-tunggak">Menunggak</span>`;
    }

    if (statusBayar === "BELUM BAYAR") {
        return `<span class="badge-belum">Belum Bayar</span>`;
    }

    if (statusBayar === "KOSONG") {
        return `<span class="badge-info">Kosong</span>`;
    }

    return "";
}

async function simpanPetak(e) {
    e.preventDefault();

    const payload = {
        action: "simpanPetak",
        petak: getValue("petak"),
        blok: getValue("blok"),
        lantai: getValue("lantai"),
        penyewa: getValue("penyewa"),
        usaha: getValue("usaha"),
        hp: getValue("hp"),
        status: getValue("statusPetak"),
        setoran: getValue("setoran"),
        catatan: getValue("catatan")
    };

    if (!payload.petak) {
        showToast("Nomor petak wajib diisi");
        return;
    }

    if (!payload.blok) {
        showToast("Blok wajib dipilih");
        return;
    }

    try {
        showLoading();

        const result = await apiPost(payload);

        showToast(result.message || "Data petak berhasil disimpan");

        resetFormPetak();
        await loadData();
    } catch (error) {
        console.error(error);
        showToast(error.message || "Gagal menyimpan data petak");
    } finally {
        hideLoading();
    }
}

function editPetak(id) {
    const data = DATA_PETAK.find(item => String(item.id) === String(id));

    if (!data) {
        showToast("Data petak tidak ditemukan");
        return;
    }

    setValue("idPetak", data.id);
    setValue("petak", data.petak);
    setValue("blok", data.blok);
    setValue("lantai", data.lantai);
    setValue("penyewa", data.penyewa);
    setValue("usaha", data.usaha);
    setValue("hp", data.hp);
    setValue("statusPetak", data.status);
    setValue("setoran", data.setoran);
    setValue("catatan", data.catatan);

    showPage("petakPage");

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
}

async function updatePetak() {
    const id = getValue("idPetak");

    if (!id) {
        showToast("Pilih data petak yang akan diupdate");
        return;
    }

    const payload = {
        action: "updatePetak",
        id,
        petak: getValue("petak"),
        blok: getValue("blok"),
        lantai: getValue("lantai"),
        penyewa: getValue("penyewa"),
        usaha: getValue("usaha"),
        hp: getValue("hp"),
        status: getValue("statusPetak"),
        setoran: getValue("setoran"),
        catatan: getValue("catatan")
    };

    try {
        showLoading();

        const result = await apiPost(payload);

        showToast(result.message || "Data petak berhasil diupdate");

        resetFormPetak();
        await loadData();
    } catch (error) {
        console.error(error);
        showToast(error.message || "Gagal update data petak");
    } finally {
        hideLoading();
    }
}

async function hapusPetak(id = "") {
    const targetId = id || getValue("idPetak");

    if (!targetId) {
        showToast("Pilih data petak yang akan dihapus");
        return;
    }

    if (!confirm("Hapus data petak ini?")) return;

    try {
        showLoading();

        const result = await apiPost({
            action: "hapusPetak",
            id: targetId
        });

        showToast(result.message || "Data petak berhasil dihapus");

        resetFormPetak();
        await loadData();
    } catch (error) {
        console.error(error);
        showToast(error.message || "Gagal menghapus data petak");
    } finally {
        hideLoading();
    }
}

function resetFormPetak() {
    $("formPetak")?.reset();
    setValue("idPetak", "");
}

/* =====================================================
DENAH PETAK VISUAL SEPERTI GAMBAR
===================================================== */

function normalPetakDenah(value) {
    return String(value || "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, "");
}

function normalBlokDenah(value) {
    return String(value || "")
        .trim()
        .toUpperCase()
        .replace("BLOK", "")
        .trim();
}

function normalLantaiDenah(value) {
    const v = String(value || "")
        .trim()
        .toUpperCase();

    if (
        v === "ATAS" ||
        v === "LANTAI 2" ||
        v === "2" ||
        v.includes("ATAS")
    ) {
        return "ATAS";
    }

    return "BAWAH";
}

function findPetakBySlot(petak, blok, lantai) {
    return DATA_PETAK.find(item => {
        return (
            normalPetakDenah(item.petak) === normalPetakDenah(petak) &&
            normalBlokDenah(item.blok) === normalBlokDenah(blok) &&
            normalLantaiDenah(item.lantai) === normalLantaiDenah(lantai)
        );
    });
}

function lihatDetailSlot(petak, blok, lantai) {
    const item = findPetakBySlot(petak, blok, lantai);

    if (!item) {
        showToast(`Data petak ${petak} Blok ${blok} Lantai ${lantai} belum ada`);
        return;
    }

    lihatDetail(item.id);
}

function getClassWarnaDenah(item) {
    if (!item) {
        return "no-data";
    }

    if (item.status === "Kosong" || item.statusBayar === "KOSONG") {
        return "kosong";
    }

    if (item.statusBayar === "MEMBAYAR") {
        return "lunas";
    }

    if (item.statusBayar === "MENUNGGAK") {
        return "tunggak";
    }

    if (item.statusBayar === "BELUM BAYAR") {
        return "belum-bayar";
    }

    return "belum-bayar";
}

function cellDenah(petak, blok, lantai, extraClass = "") {
    const item = findPetakBySlot(petak, blok, lantai);
    const warna = getClassWarnaDenah(item);

    const title = item
        ? [
            `Petak: ${item.petak}`,
            `Blok: ${item.blok}`,
            `Lantai: ${item.lantai}`,
            `Penyewa: ${item.penyewa || "-"}`,
            `Usaha: ${item.usaha || "-"}`,
            `Status Petak: ${item.status || "-"}`,
            `Status Bayar: ${item.statusBayar || "-"}`
        ].join("\n")
        : `Petak ${petak} Blok ${blok} Lantai ${lantai} belum ada di data`;

    return `
        <button
            type="button"
            class="denah-cell ${warna} ${extraClass}"
            title="${escapeHtml(title)}"
            onclick='lihatDetailSlot(${jsArg(petak)}, ${jsArg(blok)}, ${jsArg(lantai)})'>
            ${escapeHtml(petak)}
        </button>
    `;
}

function emptyCellDenah() {
    return `<div class="denah-cell-empty"></div>`;
}

function facilityDenah(label, className = "") {
    return `
        <div class="denah-facility ${className}">
            ${escapeHtml(label)}
        </div>
    `;
}

function angkaRange(start, end, step = 1) {
    const result = [];

    if (step > 0) {
        for (let i = start; i <= end; i += step) {
            result.push(i);
        }
    } else {
        for (let i = start; i >= end; i += step) {
            result.push(i);
        }
    }

    return result;
}

function renderBlokA() {
    const numbers = angkaRange(17, 1, -1);

    let cells = "";

    numbers.forEach(num => {
        cells += cellDenah(num, "A", "Bawah");

        if (num === 9) {
            cells += cellDenah("9a", "A", "Bawah", "denah-cell-small");
        } else if (num === 1) {
            cells += cellDenah("1a", "A", "Bawah", "denah-cell-small");
        } else {
            cells += emptyCellDenah();
        }

        cells += cellDenah(num, "A", "Atas");
    });

    return `
        <div class="map-area map-a">
            <div class="map-label vertical">BLOK A</div>

            <div class="denah-a-head">
                <span>Lantai Bawah</span>
                <span></span>
                <span>Lantai Atas</span>
            </div>

            <div class="denah-a-grid">
                ${cells}
            </div>
        </div>
    `;
}

function renderBlokB() {
    const atasKiri = [33, 32, 31, 30];
    const atasKanan = [29, 28, 27, 26, 25, 24, 23, 22, 21, 20, 19, 18];

    const bawahKiri = [30, 29, 28, 27];
    const bawahKanan = ["26a", 26, 25, "24a", 24, 23, 22, 21, 20, 19, 18];

    return `
        <div class="map-area map-b">

            <div class="map-label center">BLOK B</div>

            <div class="map-subtitle center">Lantai Atas</div>

            <div class="denah-row">
                ${atasKiri.map(x => cellDenah(x, "B", "Atas")).join("")}
                ${facilityDenah("POS DISHUB", "pos-dishub")}
                ${facilityDenah("Tangga", "tangga-box")}
                ${atasKanan.map(x => cellDenah(x, "B", "Atas")).join("")}
            </div>

            <div class="map-subtitle center bawah-label">Lantai Bawah</div>

            <div class="denah-row">
                ${bawahKiri.map(x => cellDenah(x, "B", "Bawah")).join("")}
                ${facilityDenah("", "pos-dishub kosong-facility")}
                ${facilityDenah("", "tangga-box kosong-facility")}
                ${bawahKanan.map(x => cellDenah(x, "B", "Bawah")).join("")}
            </div>

        </div>
    `;
}

function renderBlokC() {
    const atas = angkaRange(34, 49);
    const bawah = angkaRange(31, 46);

    let cells = "";

    for (let i = 0; i < Math.max(atas.length, bawah.length); i++) {
        const atasValue = atas[i];
        const bawahValue = bawah[i];

        cells += atasValue ? cellDenah(atasValue, "C", "Atas") : emptyCellDenah();
        cells += bawahValue ? cellDenah(bawahValue, "C", "Bawah") : emptyCellDenah();

        if (bawahValue === 31) {
            cells += cellDenah("31a", "C", "Bawah", "denah-cell-small");
        } else if (bawahValue === 44) {
            cells += cellDenah("44a", "C", "Bawah", "denah-cell-small");
        } else {
            cells += emptyCellDenah();
        }
    }

    return `
        <div class="map-area map-c">

            <div class="map-label vertical-c">BLOK C</div>

            <div class="denah-c-head">
                <span>Lantai Atas</span>
                <span>Lantai Bawah</span>
                <span></span>
            </div>

            <div class="denah-c-grid">
                ${cells}
            </div>

            <div class="tangga-c">Tangga</div>

        </div>
    `;
}

function renderBlokD() {
    const bawahKiri = [47, 48, 49, 50, 51, "51a"];
    const bawahKanan = ["52a", 52, 53, 54, 55, 56, 57, 58, 59, 60, 61];
    const atas = [50, 51, 52];

    return `
        <div class="map-area map-d">

            <div class="map-subtitle center">Lantai Bawah</div>

            <div class="denah-row">
                ${bawahKiri.map(x => cellDenah(x, "D", "Bawah")).join("")}
                ${facilityDenah("Tangga", "tangga-box")}
                ${facilityDenah("POS POLISI", "pos-polisi")}
                ${facilityDenah("Tangga", "tangga-box")}
                ${bawahKanan.map(x => cellDenah(x, "D", "Bawah")).join("")}
            </div>

            <div class="denah-d-atas">
                <span class="map-subtitle">Lantai Atas</span>
                <div class="denah-row">
                    ${atas.map(x => cellDenah(x, "D", "Atas")).join("")}
                </div>
            </div>

            <div class="map-label center blok-d-label">BLOK D</div>

        </div>
    `;
}

function renderBlokE() {
    const atasVisual = angkaRange(73, 83);
    const bawahVisual = [72, 71, 70, 69, 68, "67a", 67, 66, 65, 64, 63, 62];

    return `
        <div class="map-area map-e">

            <div class="denah-row">
                ${atasVisual.map(x => cellDenah(x, "E", "Bawah")).join("")}
            </div>

            <div class="denah-row">
                ${bawahVisual.map(x => cellDenah(x, "E", "Bawah")).join("")}
            </div>

            <div class="map-label center">BLOK E</div>

        </div>
    `;
}

function renderLegendDalamDenah() {
    return `
        <div class="map-legend-inside">
            <div class="legend-title">KET:</div>

            <div>
                <span class="legend-box lunas"></span>
                Membayar
            </div>

            <div>
                <span class="legend-box belum-bayar"></span>
                Belum Bayar
            </div>

            <div>
                <span class="legend-box tunggak"></span>
                Menunggak
            </div>

            <div>
                <span class="legend-box kosong"></span>
                Kosong
            </div>

            <div>
                <span class="legend-box no-data"></span>
                Belum Ada Data
            </div>
        </div>
    `;
}

function renderDenah() {
    const container = $("terminalMap");

    if (!container) return;

    container.className = "terminal-map-container";

    if (!DATA_PETAK || DATA_PETAK.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                Data petak belum tersedia. Silakan isi data petak atau jalankan migrasi Excel terlebih dahulu.
            </div>
        `;
        return;
    }

    container.innerHTML = `
        <div class="terminal-map-scroll">

            <div class="terminal-blueprint">

                <div class="map-title-box">
                    DENAH PETAK TERMINAL
                </div>

                ${renderBlokB()}
                ${renderBlokA()}
                ${renderBlokC()}
                ${renderBlokD()}
                ${renderBlokE()}
                ${renderLegendDalamDenah()}

            </div>

        </div>
    `;
}

/* =====================================================
PEMBAYARAN
===================================================== */

async function simpanPembayaran(e) {
    e.preventDefault();

    const id = getValue("idPembayaran");

    if (id) {
        await updatePembayaran();
        return;
    }

    const payload = {
        action: "simpanPembayaran",
        petak: getValue("bayarPetak"),
        penyewa: getValue("bayarPenyewa"),
        tanggal: getValue("tanggalBayar"),
        periode: getValue("periodeBayar"),
        nominal: getValue("nominalBayar"),
        status: getValue("statusBayar"),
        keterangan: getValue("keteranganBayar")
    };

    if (!payload.petak) {
        showToast("Nomor petak wajib diisi");
        return;
    }

    if (!payload.tanggal) {
        showToast("Tanggal bayar wajib diisi");
        return;
    }

    if (!payload.periode) {
        showToast("Periode bayar wajib diisi");
        return;
    }

    if (!payload.nominal && payload.status === "MEMBAYAR") {
        showToast("Nominal pembayaran wajib diisi");
        return;
    }

    try {
        showLoading();

        const result = await apiPost(payload);

        showToast(result.message || "Pembayaran berhasil disimpan");

        resetFormBayar();
        await loadData();
    } catch (error) {
        console.error(error);
        showToast(error.message || "Gagal menyimpan pembayaran");
    } finally {
        hideLoading();
    }
}

function editPembayaran(id) {
    const data = DATA_PEMBAYARAN.find(item => String(item.id) === String(id));

    if (!data) {
        showToast("Data pembayaran tidak ditemukan");
        return;
    }

    setValue("idPembayaran", data.id);
    setValue("bayarPetak", data.petak);
    setValue("bayarPenyewa", data.penyewa);
    setValue("tanggalBayar", data.tanggal);
    setValue("periodeBayar", data.periode);
    setValue("nominalBayar", data.nominal);
    setValue("statusBayar", data.status);
    setValue("keteranganBayar", data.keterangan);

    showPage("bayarPage");

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
}

async function updatePembayaran() {
    const id = getValue("idPembayaran");

    if (!id) {
        showToast("Pilih data pembayaran yang akan diupdate");
        return;
    }

    const payload = {
        action: "updatePembayaran",
        id,
        petak: getValue("bayarPetak"),
        penyewa: getValue("bayarPenyewa"),
        tanggal: getValue("tanggalBayar"),
        periode: getValue("periodeBayar"),
        nominal: getValue("nominalBayar"),
        status: getValue("statusBayar"),
        keterangan: getValue("keteranganBayar")
    };

    try {
        showLoading();

        const result = await apiPost(payload);

        showToast(result.message || "Pembayaran berhasil diupdate");

        resetFormBayar();
        await loadData();
    } catch (error) {
        console.error(error);
        showToast(error.message || "Gagal update pembayaran");
    } finally {
        hideLoading();
    }
}

async function hapusPembayaran(id) {
    if (!id) {
        showToast("ID pembayaran tidak ditemukan");
        return;
    }

    if (!confirm("Hapus data pembayaran ini?")) return;

    try {
        showLoading();

        const result = await apiPost({
            action: "hapusPembayaran",
            id
        });

        showToast(result.message || "Pembayaran berhasil dihapus");

        await loadData();
    } catch (error) {
        console.error(error);
        showToast(error.message || "Gagal menghapus pembayaran");
    } finally {
        hideLoading();
    }
}

function resetFormBayar() {
    $("formPembayaran")?.reset();

    setValue("idPembayaran", "");

    const today = new Date().toISOString().slice(0, 10);
    setValue("tanggalBayar", today);
    setValue("periodeBayar", getCurrentPeriode());
}

/* =====================================================
AUTO ISI PENYEWA DI FORM PEMBAYARAN
===================================================== */

function isiPenyewaPembayaran() {
    const nomorPetak = normalizePetakKey(getValue("bayarPetak"));

    if (!nomorPetak) return;

    const data = DATA_PETAK.find(item => {
        return normalizePetakKey(item.petak) === nomorPetak;
    });

    if (data) {
        setValue("bayarPenyewa", data.penyewa || "");
        if (!getValue("nominalBayar") && data.setoran) {
            setValue("nominalBayar", data.setoran);
        }
    }
}

/* =====================================================
RIWAYAT PEMBAYARAN
===================================================== */

function renderRiwayat() {
    const tbody = $("tabelRiwayat");
    if (!tbody) return;

    tbody.innerHTML = "";

    const data = [...DATA_PEMBAYARAN].sort((a, b) => {
        return String(b.tanggal || "").localeCompare(String(a.tanggal || ""));
    });

    if (data.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7">Belum ada riwayat pembayaran</td>
            </tr>
        `;
        return;
    }

    data.forEach(item => {
        tbody.innerHTML += `
            <tr>
                <td>${escapeHtml(formatTanggal(item.tanggal))}</td>
                <td>${escapeHtml(item.petak || "")}</td>
                <td>${escapeHtml(item.penyewa || "-")}</td>
                <td>${escapeHtml(item.periode || "-")}</td>
                <td>${formatRupiah(item.nominal || 0)}</td>
                <td>${renderBadgeStatusBayar(item.status)}</td>
                <td>
                    <button type="button" class="btn-mini" onclick='editPembayaran(${jsArg(item.id)})'>
                        Edit
                    </button>
                    <button type="button" class="btn-mini btn-danger" onclick='hapusPembayaran(${jsArg(item.id)})'>
                        Hapus
                    </button>
                </td>
            </tr>
        `;
    });
}

/* =====================================================
PENUNGGAK
===================================================== */

function renderPenunggak() {
    const tbody = $("tabelPenunggak");
    if (!tbody) return;

    tbody.innerHTML = "";

    const data = DATA_PETAK.filter(item => {
        return (
            item.status === "Terisi" &&
            (
                item.statusBayar === "MENUNGGAK" ||
                item.statusBayar === "BELUM BAYAR"
            )
        );
    }).sort(sortPetak);

    if (data.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="4">Tidak ada data penunggak</td>
            </tr>
        `;
        return;
    }

    data.forEach(item => {
        const bulanMenunggak = Array.isArray(item.bulanMenunggak)
            ? item.bulanMenunggak
            : [];

        tbody.innerHTML += `
            <tr>
                <td>${escapeHtml(item.petak || "")}</td>
                <td>${escapeHtml(item.blok || "-")}</td>
                <td>${escapeHtml(item.penyewa || "-")}</td>
                <td>
                    ${
                        bulanMenunggak.length > 0
                            ? bulanMenunggak.map(x => `<span class="badge-tunggak">${escapeHtml(x)}</span>`).join(" ")
                            : `<span class="badge-belum">Belum ada pembayaran</span>`
                    }
                </td>
            </tr>
        `;
    });
}

/* =====================================================
EXPORT EXCEL
===================================================== */

function exportExcel() {
    if (typeof XLSX === "undefined") {
        showToast("Library Excel belum termuat");
        return;
    }

    const dataPetak = getFilteredPetak().map(item => ({
        Petak: item.petak || "",
        Blok: item.blok || "",
        Lantai: item.lantai || "",
        Penyewa: item.penyewa || "",
        Usaha: item.usaha || "",
        HP: item.hp || "",
        StatusPetak: item.status || "",
        StatusBayar: item.statusBayar || "",
        Setoran: toNumber(item.setoran || 0),
        TotalBayar: toNumber(item.totalBayar || 0),
        JumlahBulanTerbayar: item.jumlahBulanTerbayar || 0,
        TerakhirBayar: item.terakhirBayar || "",
        Catatan: item.catatan || ""
    }));

    const dataPembayaran = DATA_PEMBAYARAN.map(item => ({
        Tanggal: item.tanggal || "",
        Petak: item.petak || "",
        Penyewa: item.penyewa || "",
        Periode: item.periode || "",
        Bulan: item.bulan || "",
        Tahun: item.tahun || "",
        Nominal: toNumber(item.nominal || 0),
        Status: item.status || "",
        Keterangan: item.keterangan || ""
    }));

    const workbook = XLSX.utils.book_new();

    const wsPetak = XLSX.utils.json_to_sheet(dataPetak);
    const wsPembayaran = XLSX.utils.json_to_sheet(dataPembayaran);

    XLSX.utils.book_append_sheet(workbook, wsPetak, "Data Petak");
    XLSX.utils.book_append_sheet(workbook, wsPembayaran, "Pembayaran");

    XLSX.writeFile(workbook, `SIPATEN_PRO_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

/* =====================================================
EXPORT PDF
===================================================== */

function exportPDF() {
    if (!window.jspdf) {
        showToast("Library PDF belum termuat");
        return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF("p", "mm", "a4");

    const data = getFilteredPetak();
    const rekap = buildLocalRekap();

    let y = 15;

    doc.setFontSize(16);
    doc.text("Laporan Data Petak Terminal", 15, y);

    y += 10;

    doc.setFontSize(10);
    doc.text(`Tanggal Cetak: ${new Date().toLocaleDateString("id-ID")}`, 15, y);

    y += 8;
    doc.text(`Total Petak: ${rekap.totalPetak}`, 15, y);
    doc.text(`Terisi: ${rekap.terisi}`, 55, y);
    doc.text(`Kosong: ${rekap.kosong}`, 90, y);
    doc.text(`Menunggak: ${rekap.menunggak}`, 125, y);

    y += 8;
    doc.text(`Total Pendapatan: ${formatRupiah(rekap.totalPendapatan)}`, 15, y);

    y += 12;

    doc.setFontSize(9);
    doc.text("Petak", 15, y);
    doc.text("Blok", 35, y);
    doc.text("Lantai", 50, y);
    doc.text("Penyewa", 75, y);
    doc.text("Status", 130, y);
    doc.text("Bayar", 160, y);

    y += 4;
    doc.line(15, y, 195, y);
    y += 6;

    data.forEach(item => {
        if (y > 280) {
            doc.addPage();
            y = 15;
        }

        doc.text(String(item.petak || "-").slice(0, 12), 15, y);
        doc.text(String(item.blok || "-").slice(0, 8), 35, y);
        doc.text(String(item.lantai || "-").slice(0, 15), 50, y);
        doc.text(String(item.penyewa || "-").slice(0, 30), 75, y);
        doc.text(String(item.status || "-").slice(0, 15), 130, y);
        doc.text(String(item.statusBayar || "-").slice(0, 18), 160, y);

        y += 7;
    });

    doc.save(`Laporan_SIPATEN_${new Date().toISOString().slice(0, 10)}.pdf`);
}

/* =====================================================
EVENT BINDING
===================================================== */

function bindEvents() {
    $("formPetak")?.addEventListener("submit", simpanPetak);
    $("formPembayaran")?.addEventListener("submit", simpanPembayaran);

    $("searchPetak")?.addEventListener("input", renderTabelPetak);
    $("filterBlok")?.addEventListener("change", renderTabelPetak);
    $("filterStatus")?.addEventListener("change", renderTabelPetak);

    $("bayarPetak")?.addEventListener("input", isiPenyewaPembayaran);
    $("bayarPetak")?.addEventListener("change", isiPenyewaPembayaran);

    $("modalPetak")?.addEventListener("click", function (event) {
        if (event.target.id === "modalPetak") {
            tutupModal();
        }
    });

    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape") {
            tutupModal();
        }
    });
}

/* =====================================================
INIT
===================================================== */

window.addEventListener("load", () => {
    loadDarkMode();
    loadTanggal();
    bindEvents();
    resetFormBayar();
    cekLogin();

    setInterval(loadTanggal, 60000);
});

/* =====================================================
AUTO REFRESH
===================================================== */

setInterval(() => {
    if (localStorage.getItem("sipaten_login") === "true") {
        refreshSemua();
    }
}, 300000);

/* =====================================================
END SCRIPT.JS FINAL
===================================================== */