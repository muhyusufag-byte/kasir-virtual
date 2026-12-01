const STORAGE_KEY = "kasir_virtual_transaksi_v1";
// Isi URL endpoint backend (misalnya Cloudflare Workers) saat sudah siap digunakan
const ENDPOINT_API = "";

const formTransaksi = document.getElementById("formTransaksi");
const namaItemInput = document.getElementById("namaItem");
const jumlahItemInput = document.getElementById("jumlahItem");
const hargaItemInput = document.getElementById("hargaItem");
const daftarTransaksiEl = document.getElementById("daftarTransaksi");
const jumlahAntreanEl = document.getElementById("jumlahAntrean");
const pesanStatusEl = document.getElementById("pesanStatus");
const statusKoneksiEl = document.getElementById("statusKoneksi");
const btnSinkron = document.getElementById("btnSinkron");
const btnHapusRiwayat = document.getElementById("btnHapusRiwayat");

function muatTransaksi() {
  try {
    const mentah = localStorage.getItem(STORAGE_KEY);
    return mentah ? JSON.parse(mentah) : [];
  } catch (err) {
    console.error("Gagal membaca localStorage:", err);
    return [];
  }
}

function simpanTransaksi(data) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function formatRupiah(angka) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0
  }).format(angka);
}

function perbaruiStatusKoneksi() {
  const online = navigator.onLine;
  statusKoneksiEl.textContent = online ? "Online" : "Offline";
  statusKoneksiEl.className = `badge ${online ? "badge-online" : "badge-offline"}`;
}

function renderTampilan() {
  const data = muatTransaksi();
  const antreanPending = data.filter((item) => item.status === "pending");
  jumlahAntreanEl.textContent = String(antreanPending.length);

  if (data.length === 0) {
    daftarTransaksiEl.innerHTML = `
      <tr>
        <td colspan="5" class="empty">Belum ada transaksi tercatat.</td>
      </tr>
    `;
    return;
  }

  daftarTransaksiEl.innerHTML = data
    .slice()
    .reverse()
    .map((trx) => {
      const labelStatus =
        trx.status === "synced"
          ? `<span class="tag-synced">Tersinkron</span>`
          : `<span class="tag-pending">Antrean</span>`;

      return `
        <tr>
          <td>${trx.waktu}</td>
          <td>${trx.nama}</td>
          <td>${trx.qty}</td>
          <td>${formatRupiah(trx.total)}</td>
          <td>${labelStatus}</td>
        </tr>
      `;
    })
    .join("");
}

function tampilkanPesan(teks) {
  pesanStatusEl.textContent = teks;
}

formTransaksi.addEventListener("submit", (event) => {
  event.preventDefault();

  const nama = namaItemInput.value.trim();
  const qty = Number(jumlahItemInput.value);
  const harga = Number(hargaItemInput.value);

  if (!nama || qty < 1 || harga < 0) {
    tampilkanPesan("Periksa kembali nama item, jumlah, dan harga.");
    return;
  }

  const transaksiBaru = {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    waktu: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
    nama,
    qty,
    harga,
    total: qty * harga * 1.1,
    status: "pending"
  };

  const semuaData = muatTransaksi();
  semuaData.push(transaksiBaru);
  simpanTransaksi(semuaData);

  formTransaksi.reset();
  jumlahItemInput.value = "1";
  namaItemInput.focus();

  renderTampilan();
  tampilkanPesan("Transaksi tersimpan di penyimpanan lokal (antrean siap sinkron).");
});

async function sinkronkanAntrean() {
  if (!navigator.onLine) {
    tampilkanPesan("Perangkat sedang offline. Data tetap aman di antrean lokal.");
    return;
  }

  if (!ENDPOINT_API) {
    tampilkanPesan("ENDPOINT_API belum diisi. Transaksi tetap tersimpan aman di lokal.");
    return;
  }

  const semuaData = muatTransaksi();
  const pending = semuaData.filter((item) => item.status === "pending");

  if (pending.length === 0) {
    tampilkanPesan("Tidak ada transaksi dalam antrean sinkronisasi.");
    return;
  }

  try {
    const respon = await fetch(ENDPOINT_API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ transaksi: pending })
    });

    if (!respon.ok) {
      throw new Error(`HTTP ${respon.status}`);
    }

    const idTerkirim = new Set(pending.map((item) => item.id));
    const dataTerbaru = semuaData.map((item) =>
      idTerkirim.has(item.id) ? { ...item, status: "synced" } : item
    );

    simpanTransaksi(dataTerbaru);
    renderTampilan();
    tampilkanPesan(`${pending.length} transaksi berhasil disinkronkan ke server.`);
  } catch (err) {
    console.error("Gagal sinkronisasi:", err);
    tampilkanPesan("Sinkronisasi gagal sementara. Antrean tetap dipertahankan.");
  }
}

btnSinkron.addEventListener("click", sinkronkanAntrean);

btnHapusRiwayat.addEventListener("click", () => {
  localStorage.removeItem(STORAGE_KEY);
  renderTampilan();
  tampilkanPesan("Riwayat transaksi lokal telah dibersihkan.");
});

window.addEventListener("online", () => {
  perbaruiStatusKoneksi();
  tampilkanPesan("Koneksi internet kembali aktif.");
});

window.addEventListener("offline", () => {
  perbaruiStatusKoneksi();
  tampilkanPesan("Koneksi terputus. Mode offline aktif.");
});

perbaruiStatusKoneksi();
renderTampilan();