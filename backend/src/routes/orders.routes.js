const express = require('express');
const rateLimit = require('express-rate-limit');
const { randomBytes } = require('node:crypto');
const { createAuthenticate, authorizeRoles } = require('../middleware/auth');
const parseGram = require('../utils/weight');
const { calculateTotalWeight } = parseGram;
const {
  getPaymentDeadlineIso,
  isOrderPaymentExpired,
  restoreOrderStock,
  expireOrderInTransaction,
  expireSingleOrderIfOverdue,
} = require('../utils/orderExpiration');
const { syncOrderWithMidtrans } = require('../utils/paymentSync');

const MAX_ITEMS = 100;
const MAX_QUANTITY = 1000;
const MAX_MONEY_CENTS = 999999999999;
const PHONE_PATTERN = /^(\+62|62|0)8\d{8,11}$/;
const PICKUP_METHOD = 'ambil_di_toko';
const COURIER_METHOD = 'kurir';
const PAYMENT_METHODS = ['midtrans', 'cod'];

function isValidIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function wibStartUtc(dateStr) {
  return new Date(`${dateStr}T00:00:00+07:00`);
}

function wibNextDayStartUtc(dateStr) {
  const start = new Date(`${dateStr}T00:00:00+07:00`);
  return new Date(start.getTime() + 24 * 60 * 60 * 1000);
}

function validatePayload(body) {
  const errors = {};
  const nama = typeof body?.nama_pemesan === 'string' ? body.nama_pemesan.trim() : '';
  const noHp = typeof body?.no_hp === 'string'
    ? body.no_hp.trim().replace(/[\s-]/g, '')
    : '';
  const catatan = body?.catatan === undefined ? '' : body.catatan;
  const metode = body?.metode_penerimaan;
  const metodePembayaran = body?.metode_pembayaran ?? 'midtrans';
  const alamat = body?.alamat_lengkap === undefined ? '' : body.alamat_lengkap;
  const wilayah = body?.wilayah === undefined ? '' : body.wilayah;
  const quantities = new Map();

  if (!nama) errors.nama_pemesan = 'Kolom ini wajib diisi';
  else if (nama.length > 100) errors.nama_pemesan = 'Nama maksimal 100 karakter';
  if (!noHp) errors.no_hp = 'Kolom ini wajib diisi';
  else if (!PHONE_PATTERN.test(noHp)) {
    errors.no_hp = 'Masukkan nomor HP yang valid (contoh: 081234567890)';
  }
  if (metode !== PICKUP_METHOD && metode !== COURIER_METHOD) {
    errors.metode_penerimaan = 'Pilih cara menerima pesanan';
  }
  if (!PAYMENT_METHODS.includes(metodePembayaran)) {
    errors.metode_pembayaran = 'Pilih metode pembayaran yang tersedia';
  } else if (metodePembayaran === 'cod' && metode !== COURIER_METHOD) {
    errors.metode_pembayaran = 'COD hanya tersedia untuk pengiriman kurir';
  }
  if (typeof catatan !== 'string' || catatan.length > 2000) {
    errors.catatan = 'Catatan maksimal 2000 karakter';
  }
  if (typeof alamat !== 'string' || alamat.length > 1000) {
    errors.alamat_lengkap = 'Alamat maksimal 1000 karakter';
  } else if (metode === COURIER_METHOD && !alamat.trim()) {
    errors.alamat_lengkap = 'Kolom ini wajib diisi';
  }
  if (typeof wilayah !== 'string' || wilayah.length > 255) {
    errors.wilayah = 'Wilayah maksimal 255 karakter';
  } else if (metode === COURIER_METHOD && !wilayah.trim()) {
    errors.wilayah = 'Pilih wilayah tujuan';
  }

  const items = body && Array.isArray(body.items) ? body.items : [];
  if (items.length === 0 || items.length > MAX_ITEMS) {
    errors.items = 'Pilih 1 sampai 100 produk';
  }
  for (const item of items) {
    const productId = Number(item?.product_id);
    const quantity = Number(item?.jumlah);
    const key = Number.isSafeInteger(productId) && productId > 0
      ? `items.${productId}`
      : 'items';

    if (!Number.isSafeInteger(productId) || productId < 1) {
      errors[key] = 'Produk tidak valid';
    } else if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
      errors[key] = 'Jumlah harus berupa bilangan bulat positif';
    } else {
      const combined = (quantities.get(productId) || 0) + quantity;
      if (!Number.isSafeInteger(combined) || combined > MAX_QUANTITY) {
        errors[key] = `Jumlah maksimal ${MAX_QUANTITY} per produk`;
      } else {
        quantities.set(productId, combined);
      }
    }
  }

  let destinationId;
  let selectedRateId;
  if (metode === COURIER_METHOD) {
    destinationId = String(body?.destination_id ?? '');
    selectedRateId = typeof body?.selected_rate_id === 'string'
      ? body.selected_rate_id.trim()
      : '';
    if (!/^\d+$/.test(destinationId) ||
        !Number.isSafeInteger(Number(destinationId)) || Number(destinationId) < 1) {
      errors.destination_id = 'Pilih wilayah tujuan yang valid';
    }
    if (!selectedRateId || selectedRateId.length > 100) {
      errors.selected_rate_id = 'Pilih layanan kurir';
    }
  }

  return {
    errors,
    values: {
      nama,
      noHp,
      catatan: typeof catatan === 'string' ? catatan.trim() : '',
      metode,
      metodePembayaran,
      alamat: typeof alamat === 'string' ? alamat.trim() : '',
      wilayah: typeof wilayah === 'string' ? wilayah.trim() : '',
      destinationId,
      selectedRateId,
    },
    quantities,
  };
}

function moneyInCents(value) {
  const cents = Math.round(Number(value) * 100);
  return Number.isSafeInteger(cents) && cents >= 0 && cents <= MAX_MONEY_CENTS
    ? cents
    : null;
}

const STATUS_CANONICAL = {
  menunggu: 'menunggu',
  'menunggu pembayaran': 'menunggu',
  dibayar: 'dibayar',
  diproses: 'diproses',
  siap: 'siap',
  'siap diambil': 'siap_diambil',
  'siap dikirim': 'siap_dikirim',
  'siap diambil/dikirim': 'siap',
  siap_diambil: 'siap_diambil',
  siap_dikirim: 'siap_dikirim',
  siap_diambil_dikirim: 'siap',
  selesai: 'selesai',
  dibatalkan: 'batal',
  batal: 'batal',
};

function orderStatusLabel(status, metodePenerimaan, statusPembayaran) {
  if (status === 'batal') return 'Dibatalkan';
  if (status === 'selesai') return 'Selesai';
  if (status === 'siap_dikirim') return 'Siap Dikirim';
  if (status === 'siap_diambil') return 'Siap Diambil';
  if (status === 'siap_diambil_dikirim') {
    return metodePenerimaan === 'kurir' ? 'Siap Dikirim' : 'Siap Diambil';
  }
  if (status === 'diproses') return 'Diproses';
  if (status === 'dibayar' || statusPembayaran === 'berhasil') return 'Dibayar';
  return 'Menunggu Pembayaran';
}

function formatOrder(row, items = []) {
  const subtotal = Number(row.subtotal ?? row.subtotal_produk ?? 0);
  const ongkir = Number(row.ongkir ?? row.ongkos_kirim ?? 0);
  const total = Number(row.total ?? row.total_bayar ?? 0);
  const rawDate = row.tanggal ?? row.tanggal_transaksi;
  let tanggalIso;
  try {
    const d = rawDate instanceof Date ? rawDate : (rawDate ? new Date(rawDate) : new Date());
    tanggalIso = isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
  } catch {
    tanggalIso = new Date().toISOString();
  }

  const statusLabel = orderStatusLabel(
    row.status ?? row.status_transaksi,
    row.metode_penerimaan,
    row.status_pembayaran,
  );
  const metodePembayaran = row.metode_pembayaran === 'cod' ? 'cod' : 'midtrans';
  const batasPembayaran = getPaymentDeadlineIso(tanggalIso, metodePembayaran);
  const kedaluwarsaPembayaran =
    metodePembayaran !== 'cod'
    && statusLabel === 'Dibatalkan'
    && (
      row.status_pembayaran === 'gagal'
      || (batasPembayaran ? Date.now() >= new Date(batasPembayaran).getTime() : false)
    );

  return {
    id: Number(row.id ?? row.id_transaksi),
    nomor_pesanan: row.nomor_pesanan ?? row.kode_transaksi,
    status: statusLabel,
    status_pembayaran: row.status_pembayaran || null,
    metode_pembayaran: metodePembayaran,
    tanggal: tanggalIso,
    batas_pembayaran: batasPembayaran,
    kedaluwarsa_pembayaran: kedaluwarsaPembayaran,
    nama_pemesan: row.nama_pemesan ?? row.nama_pelanggan,
    no_hp: row.no_hp ?? row.no_telepon,
    catatan: row.catatan || '',
    metode_penerimaan: row.metode_penerimaan === 'kurir' ? COURIER_METHOD : PICKUP_METHOD,
    wilayah: row.wilayah || '',
    alamat_lengkap: row.alamat_lengkap ?? row.alamat_pelanggan ?? '',
    layanan_kurir: row.layanan_kurir || null,
    items: (items || []).map((item) => ({
      product_id: Number(item.product_id ?? item.id_produk),
      nama: item.nama ?? item.nama_produk,
      kategori: item.kategori ?? item.nama_kategori,
      harga: Number(item.harga ?? item.harga_satuan),
      jumlah: Number(item.jumlah),
      subtotal: Number(item.subtotal),
      ...(item.foto_produk ? { foto_produk: item.foto_produk } : {}),
    })),
    subtotal,
    diskon: Math.max(0, subtotal + ongkir - total),
    ongkir,
    total,
  };
}

function maskPhone(phone) {
  const value = String(phone || '').trim();
  if (!value) return '';
  if (value.length <= 4) return '*'.repeat(value.length);
  const tail = value.slice(-3);
  const head = value.length > 7 ? value.slice(0, 4) : '';
  return `${head}${'*'.repeat(Math.max(3, value.length - head.length - tail.length))}${tail}`;
}

function maskAddress(address, wilayah) {
  if (wilayah && String(wilayah).trim()) return String(wilayah).trim();
  const value = String(address || '').trim();
  if (!value) return '';
  const parts = value.split(',').map((p) => p.trim()).filter(Boolean);
  return parts.length > 1 ? parts.slice(-2).join(', ') : `${value.slice(0, 6)}***`;
}

function createOrdersRoutes(db, jwtSecretOrShipping, maybeShipping, maybePayment) {
  let jwtSecret;
  let shippingClient;
  let paymentClient;
  if (typeof jwtSecretOrShipping === 'string') {
    jwtSecret = jwtSecretOrShipping;
    shippingClient = maybeShipping;
    paymentClient = maybePayment;
  } else {
    shippingClient = jwtSecretOrShipping;
    paymentClient = maybeShipping;
  }

  const router = express.Router();
  const authenticate = typeof jwtSecret === 'string'
    ? createAuthenticate(db, jwtSecret)
    : (req, res, next) => next();

  router.get(
    '/',
    authenticate,
    authorizeRoles('admin', 'pegawai'),
    async (req, res, next) => {
      try {
        const { status, search, dari, sampai } = req.query;
        let page = Number.parseInt(req.query.page, 10);
        if (!Number.isInteger(page) || page < 1) page = 1;
        let limit = Number.parseInt(req.query.limit, 10);
        if (!Number.isInteger(limit) || limit < 1) limit = 20;
        if (limit > 100) limit = 100;

        const dariStr = typeof dari === 'string' ? dari.trim() : '';
        const sampaiStr = typeof sampai === 'string' ? sampai.trim() : '';

        if (dariStr && !isValidIsoDate(dariStr)) {
          return res.status(422).json({
            message: 'Format tanggal mulai tidak valid',
            errors: { dari: 'Gunakan format YYYY-MM-DD' },
          });
        }
        if (sampaiStr && !isValidIsoDate(sampaiStr)) {
          return res.status(422).json({
            message: 'Format tanggal akhir tidak valid',
            errors: { sampai: 'Gunakan format YYYY-MM-DD' },
          });
        }
        if (dariStr && sampaiStr && dariStr > sampaiStr) {
          return res.status(422).json({
            message: 'Tanggal mulai tidak boleh melebihi tanggal akhir',
            errors: { dari: 'Rentang tanggal tidak valid' },
          });
        }

        const conditions = ["t.jenis_transaksi = 'online'"];
        const params = [];

        if (dariStr) {
          conditions.push('t.tanggal_transaksi >= ?');
          params.push(wibStartUtc(dariStr));
        }
        if (sampaiStr) {
          conditions.push('t.tanggal_transaksi < ?');
          params.push(wibNextDayStartUtc(sampaiStr));
        }

        if (status !== undefined && status !== null && String(status).trim() !== '') {
          const raw = String(status).trim().toLowerCase();
          if (raw === 'semua') {
            // No filter
          } else if (!(raw in STATUS_CANONICAL)) {
            return res.status(422).json({
              message: 'Status pesanan tidak valid',
              errors: { status: 'Status tidak dikenal' },
            });
          } else {
            const mapped = STATUS_CANONICAL[raw];
            if (mapped === 'menunggu') {
              conditions.push("t.status_transaksi = 'menunggu' AND (pb.status_pembayaran IS NULL OR pb.status_pembayaran <> 'berhasil')");
            } else if (mapped === 'dibayar') {
              conditions.push("(t.status_transaksi = 'dibayar' OR (t.status_transaksi = 'menunggu' AND pb.status_pembayaran = 'berhasil'))");
            } else if (mapped === 'diproses') {
              conditions.push("t.status_transaksi = 'diproses'");
            } else if (mapped === 'siap') {
              conditions.push("t.status_transaksi IN ('siap_diambil', 'siap_dikirim', 'siap_diambil_dikirim')");
            } else if (mapped === 'siap_diambil') {
              conditions.push("(t.status_transaksi = 'siap_diambil' OR (t.status_transaksi = 'siap_diambil_dikirim' AND t.metode_penerimaan = 'pickup'))");
            } else if (mapped === 'siap_dikirim') {
              conditions.push("(t.status_transaksi = 'siap_dikirim' OR (t.status_transaksi = 'siap_diambil_dikirim' AND t.metode_penerimaan = 'kurir'))");
            } else if (mapped === 'selesai') {
              conditions.push("t.status_transaksi = 'selesai'");
            } else if (mapped === 'batal') {
              conditions.push("t.status_transaksi = 'batal'");
            }
          }
        }

        if (typeof search === 'string' && search.trim() !== '') {
          conditions.push('(t.kode_transaksi LIKE ? OR t.nama_pelanggan LIKE ?)');
          const term = `%${search.trim()}%`;
          params.push(term, term);
        }

        const whereSql = conditions.join(' AND ');
        const offset = (page - 1) * limit;

        const countQuery = `
          SELECT COUNT(DISTINCT t.id_transaksi) AS total
          FROM transaksi t
          LEFT JOIN (
            SELECT p1.id_transaksi, p1.status_pembayaran
            FROM pembayaran p1
            INNER JOIN (
              SELECT id_transaksi, MAX(id_pembayaran) AS max_id
              FROM pembayaran
              GROUP BY id_transaksi
            ) p2 ON p1.id_pembayaran = p2.max_id
          ) pb ON pb.id_transaksi = t.id_transaksi
          WHERE ${whereSql}
        `;
        const [countRows] = await db.query(countQuery, params);
        const total = Number(countRows[0]?.total || 0);

        const listQuery = `
          SELECT t.id_transaksi AS id, t.kode_transaksi AS nomor_pesanan,
                 t.nama_pelanggan AS nama_pemesan,
                 t.tanggal_transaksi AS tanggal,
                 t.total_bayar AS total,
                 t.metode_penerimaan,
                 t.status_transaksi,
                 pb.status_pembayaran,
                 pb.metode_pembayaran
          FROM transaksi t
          LEFT JOIN (
            SELECT p1.id_transaksi, p1.status_pembayaran, p1.metode_pembayaran
            FROM pembayaran p1
            INNER JOIN (
              SELECT id_transaksi, MAX(id_pembayaran) AS max_id
              FROM pembayaran
              GROUP BY id_transaksi
            ) p2 ON p1.id_pembayaran = p2.max_id
          ) pb ON pb.id_transaksi = t.id_transaksi
          WHERE ${whereSql}
          ORDER BY t.tanggal_transaksi DESC, t.id_transaksi DESC
          LIMIT ? OFFSET ?
        `;
        const [rows] = await db.query(listQuery, [...params, limit, offset]);

        const data = rows.map((row) => ({
          nomor_pesanan: row.nomor_pesanan,
          nama_pemesan: row.nama_pemesan,
          tanggal: row.tanggal instanceof Date ? row.tanggal.toISOString() : new Date(row.tanggal).toISOString(),
          total: Math.round(Number(row.total)),
          metode_penerimaan: row.metode_penerimaan === 'kurir' ? 'kurir' : 'ambil_di_toko',
          metode_pembayaran: row.metode_pembayaran === 'cod' ? 'cod' : 'midtrans',
          status_pembayaran: row.status_pembayaran === 'berhasil' ? 'dibayar' : (row.status_pembayaran || 'menunggu'),
          status: orderStatusLabel(row.status_transaksi, row.metode_penerimaan, row.status_pembayaran),
        }));

        return res.json({
          data,
          meta: { page, limit, total },
        });
      } catch (error) {
        return next(error);
      }
    },
  );

  router.patch(
    '/:nomor/status',
    authenticate,
    authorizeRoles('admin', 'pegawai'),
    async (req, res, next) => {
      const rawStatus = typeof req.body?.status === 'string' ? req.body.status.trim() : '';
      if (!rawStatus) {
        return res.status(422).json({
          message: 'Status pesanan tidak valid',
          errors: { status: 'Status wajib diisi' },
        });
      }

      const normalized = rawStatus.toLowerCase();
      if (!(normalized in STATUS_CANONICAL)) {
        return res.status(422).json({
          message: 'Status pesanan tidak valid',
          errors: { status: 'Status tidak dikenal' },
        });
      }

      const targetAction = STATUS_CANONICAL[normalized];
      if (targetAction === 'menunggu' || targetAction === 'dibayar') {
        return res.status(422).json({
          message: 'Status Menunggu Pembayaran dan Dibayar tidak boleh diset lewat endpoint ini',
        });
      }

      if (req.user.role === 'pegawai' && (targetAction === 'selesai' || targetAction === 'batal')) {
        return res.status(403).json({ message: 'Akses ditolak' });
      }

      let connection;
      let transactionStarted = false;
      try {
        connection = typeof db.getConnection === 'function' ? await db.getConnection() : db;
        if (typeof connection.beginTransaction !== 'function') {
          throw new Error('Koneksi database tidak mendukung transaksi atomik');
        }
        await connection.beginTransaction();
        transactionStarted = true;

        const [orders] = await connection.query(
          `SELECT t.id_transaksi AS id, t.kode_transaksi AS nomor_pesanan,
                  t.status_transaksi AS status, t.tanggal_transaksi AS tanggal,
                  t.nama_pelanggan AS nama_pemesan, t.no_telepon AS no_hp,
                  t.catatan, t.metode_penerimaan,
                  t.alamat_pelanggan AS alamat_lengkap,
                  t.subtotal_produk AS subtotal, t.ongkos_kirim AS ongkir,
                  t.total_bayar AS total, t.stock_reserved,
                  p.wilayah_tujuan AS wilayah,
                  p.layanan_kurir,
                  (SELECT pb.status_pembayaran
                   FROM pembayaran pb
                   WHERE pb.id_transaksi = t.id_transaksi
                   ORDER BY pb.id_pembayaran DESC
                   LIMIT 1) AS status_pembayaran,
                  (SELECT pb.metode_pembayaran
                   FROM pembayaran pb
                   WHERE pb.id_transaksi = t.id_transaksi
                   ORDER BY pb.id_pembayaran DESC
                   LIMIT 1) AS metode_pembayaran
           FROM transaksi t
           LEFT JOIN pengiriman p ON p.id_transaksi = t.id_transaksi
           WHERE t.kode_transaksi = ? AND t.jenis_transaksi = 'online'
           FOR UPDATE`,
          [req.params.nomor],
        );

        if (!orders.length) {
          await connection.rollback();
          transactionStarted = false;
          return res.status(404).json({ message: 'Pesanan tidak ditemukan' });
        }

        const order = orders[0];
        const orderId = order.id ?? order.id_transaksi;
        let currentEffective = order.status ?? order.status_transaksi;
        if (currentEffective === 'menunggu' && order.status_pembayaran === 'berhasil') {
          currentEffective = 'dibayar';
        }

        if (currentEffective === 'selesai') {
          await connection.rollback();
          transactionStarted = false;
          return res.status(422).json({
            message: 'Pesanan yang sudah selesai tidak dapat diubah statusnya',
          });
        }
        if (currentEffective === 'batal') {
          await connection.rollback();
          transactionStarted = false;
          return res.status(422).json({
            message: 'Pesanan yang sudah dibatalkan tidak dapat diubah statusnya',
          });
        }

        if (currentEffective === 'menunggu') {
          if (targetAction === 'diproses' && order.metode_pembayaran !== 'cod') {
            await connection.rollback();
            transactionStarted = false;
            return res.status(422).json({ message: 'Pesanan belum dibayar' });
          }
          if (targetAction !== 'batal' &&
              !(targetAction === 'diproses' && order.metode_pembayaran === 'cod')) {
            await connection.rollback();
            transactionStarted = false;
            return res.status(422).json({ message: 'Transisi status tidak valid' });
          }
        } else if (currentEffective === 'dibayar') {
          if (targetAction !== 'diproses' && targetAction !== 'batal') {
            await connection.rollback();
            transactionStarted = false;
            return res.status(422).json({ message: 'Transisi status tidak valid' });
          }
        } else if (currentEffective === 'diproses') {
          if (targetAction !== 'siap' && targetAction !== 'siap_diambil' && targetAction !== 'siap_dikirim' && targetAction !== 'batal') {
            await connection.rollback();
            transactionStarted = false;
            return res.status(422).json({ message: 'Transisi status tidak valid' });
          }
        } else if (currentEffective === 'siap_diambil' || currentEffective === 'siap_dikirim' || currentEffective === 'siap_diambil_dikirim') {
          if (targetAction !== 'selesai' && targetAction !== 'batal') {
            await connection.rollback();
            transactionStarted = false;
            return res.status(422).json({ message: 'Transisi status tidak valid' });
          }
        }

        let nextDbStatus = targetAction;
        if (targetAction === 'siap') {
          nextDbStatus = order.metode_penerimaan === 'kurir' ? 'siap_dikirim' : 'siap_diambil';
        }

        if (targetAction === 'batal') {
          await restoreOrderStock(connection, {
            orderId,
            stockReserved: order.stock_reserved,
            adminId: req.user.role === 'admin' ? req.user.id : null,
            keterangan: `Pengembalian stok pesanan dibatalkan ${order.nomor_pesanan ?? order.kode_transaksi}`,
          });
        }

        if (targetAction === 'selesai' && order.metode_pembayaran === 'cod') {
          await connection.query(
            `UPDATE pembayaran
             SET status_pembayaran = 'berhasil', tanggal_pembayaran = CURRENT_TIMESTAMP
             WHERE id_transaksi = ? AND metode_pembayaran = 'cod'
               AND status_pembayaran = 'menunggu'`,
            [orderId],
          );
        }

        await connection.query(
          targetAction === 'batal'
            ? 'UPDATE transaksi SET status_transaksi = ?, stock_reserved = 0 WHERE id_transaksi = ?'
            : 'UPDATE transaksi SET status_transaksi = ? WHERE id_transaksi = ?',
          [nextDbStatus, orderId],
        );

        order.status = nextDbStatus;
        order.status_transaksi = nextDbStatus;

        const [items] = await connection.query(
          `SELECT dt.id_produk AS product_id, p.nama_produk AS nama,
                  k.nama_kategori AS kategori, p.foto_produk, dt.harga_satuan AS harga,
                  dt.jumlah, dt.subtotal
           FROM detail_transaksi dt
           JOIN produk p ON p.id_produk = dt.id_produk
           LEFT JOIN kategori k ON k.id_kategori = p.id_kategori
           WHERE dt.id_transaksi = ?
           ORDER BY dt.id_detail_transaksi`,
          [orderId],
        );

        await connection.commit();
        transactionStarted = false;

        return res.json({ data: formatOrder(order, items) });
      } catch (error) {
        if (transactionStarted) {
          try {
            await connection.rollback();
          } catch (rollbackError) {
            return next(rollbackError);
          }
        }
        return next(error);
      } finally {
        if (connection && typeof connection.release === 'function') {
          connection.release();
        }
      }
    },
  );

  router.post('/', async (req, res, next) => {
    const { errors, values, quantities } = validatePayload(req.body);
    if (Object.keys(errors).length) {
      return res.status(422).json({ message: 'Data pesanan tidak valid', errors });
    }

    const productIds = [...quantities.keys()].sort((a, b) => a - b);
    let shippingRate = null;
    let quotedWeight;
    try {
      if (values.metode === COURIER_METHOD) {
        const placeholders = productIds.map(() => '?').join(', ');
        const [products] = await db.query(
          `SELECT id_produk, satuan
           FROM produk
           WHERE archived_at IS NULL AND id_produk IN (${placeholders})`,
          productIds,
        );
        if (products.length !== productIds.length) {
          return res.status(422).json({
            message: 'Keranjang berisi produk yang tidak tersedia',
            errors: { items: 'Periksa kembali produk pada keranjang' },
          });
        }

        const weightResult = calculateTotalWeight(products, quantities);
        quotedWeight = weightResult.weight;
        if (quotedWeight === null && weightResult.invalidProductId !== undefined) {
          return res.status(422).json({
            message: 'Berat produk belum diatur dengan benar',
            errors: { [`items.${weightResult.invalidProductId}`]: 'Periksa satuan produk' },
          });
        }
        if (quotedWeight === null) {
          return res.status(422).json({
            message: 'Berat keranjang tidak valid',
            errors: { items: 'Periksa kembali jumlah produk' },
          });
        }

        const rates = await shippingClient.calculateDomesticCost({
          destination: values.destinationId,
          weight: quotedWeight,
        });
        shippingRate = Array.isArray(rates)
          ? rates.find((rate) => rate.id === values.selectedRateId)
          : null;
        if (!shippingRate || !Number.isSafeInteger(Number(shippingRate.cost)) ||
            Number(shippingRate.cost) < 0) {
          return res.status(422).json({
            message: 'Tarif kurir sudah berubah. Pilih kembali layanan pengiriman.',
            errors: { selected_rate_id: 'Pilih layanan kurir yang tersedia' },
          });
        }
      }
    } catch (error) {
      if (Number.isInteger(error.statusCode)) {
        return res.status(error.statusCode).json({ message: error.message });
      }
      return next(error);
    }

    let connection;
    let transactionStarted = false;
    try {
      connection = typeof db.getConnection === 'function' ? await db.getConnection() : db;
      if (typeof connection.beginTransaction !== 'function') {
        throw new Error('Koneksi database tidak mendukung transaksi atomik');
      }
      await connection.beginTransaction();
      transactionStarted = true;

      const lines = [];
      let lockedWeight = 0;
      for (const productId of productIds) {
        const [rows] = await connection.query(
          `SELECT id_produk, nama_produk, harga_jual, jumlah_stok, archived_at, satuan
           FROM produk WHERE id_produk = ? FOR UPDATE`,
          [productId],
        );
        const product = rows[0];
        if (!product || product.archived_at) {
          errors[`items.${productId}`] = 'Produk tidak ditemukan atau sudah tidak tersedia';
          continue;
        }

        const quantity = quantities.get(productId);
        const stock = Number(product.jumlah_stok);
        if (!Number.isSafeInteger(stock) || stock < quantity) {
          errors[`items.${productId}`] =
            `Stok tidak mencukupi. Stok tersedia: ${Number.isFinite(stock) ? stock : 0}`;
          continue;
        }

        const priceCents = moneyInCents(product.harga_jual);
        const subtotalCents = priceCents === null ? null : priceCents * quantity;
        if (priceCents === null || !Number.isSafeInteger(subtotalCents) ||
            subtotalCents > MAX_MONEY_CENTS) {
          errors[`items.${productId}`] = 'Harga atau jumlah produk tidak valid';
          continue;
        }

        if (values.metode === COURIER_METHOD) {
          const itemWeight = parseGram(product.satuan);
          if (itemWeight < 1) {
            errors[`items.${productId}`] = 'Berat produk belum diatur dengan benar';
            continue;
          }
          lockedWeight += itemWeight * quantity;
        }
        lines.push({
          id: productId,
          nama: product.nama_produk,
          hargaCents: priceCents,
          jumlah: quantity,
          subtotalCents,
          stockBefore: stock,
        });
      }

      if (values.metode === COURIER_METHOD && lockedWeight !== quotedWeight) {
        errors.destination_id = 'Data berat produk berubah. Periksa kembali ongkir.';
      }
      if (Object.keys(errors).length) {
        await connection.rollback();
        transactionStarted = false;
        return res.status(422).json({ message: 'Data pesanan tidak valid', errors });
      }

      const subtotalCents = lines.reduce((sum, line) => sum + line.subtotalCents, 0);
      if (!Number.isSafeInteger(subtotalCents) || subtotalCents > MAX_MONEY_CENTS) {
        throw new Error('Total pesanan di luar batas yang didukung');
      }
      const discountCents = 0;
      const shippingCents = values.metode === COURIER_METHOD
        ? Number(shippingRate.cost) * 100
        : 0;
      const totalCents = subtotalCents - discountCents + shippingCents;
      if (!Number.isSafeInteger(shippingCents) || shippingCents > MAX_MONEY_CENTS ||
          !Number.isSafeInteger(totalCents) || totalCents > MAX_MONEY_CENTS) {
        throw new Error('Total pesanan di luar batas yang didukung');
      }

      const now = new Date();
      const dateCode = now.toISOString().slice(0, 10).replace(/-/g, '');
      const nomorPesanan = `TA-${dateCode}-${randomBytes(12).toString('hex').toUpperCase()}`;
      const address = values.metode === COURIER_METHOD ? values.alamat : null;
      const databaseMethod = values.metode === COURIER_METHOD ? 'kurir' : 'pickup';
      const [result] = await connection.query(
        `INSERT INTO transaksi (
           kode_transaksi, jenis_transaksi, nama_pelanggan, no_telepon, alamat_pelanggan,
           metode_penerimaan, subtotal_produk, ongkos_kirim, total_bayar,
           status_transaksi, stock_reserved, catatan
         ) VALUES (?, 'online', ?, ?, ?, ?, ?, ?, ?, 'menunggu', 1, ?)`,
        [
          nomorPesanan,
          values.nama,
          values.noHp,
          address,
          databaseMethod,
          (subtotalCents / 100).toFixed(2),
          (shippingCents / 100).toFixed(2),
          (totalCents / 100).toFixed(2),
          values.catatan,
        ],
      );
      const transactionId = result.insertId;
      for (const line of lines) {
        const stockAfter = line.stockBefore - line.jumlah;
        await connection.query(
          `UPDATE produk
           SET jumlah_stok = ?, status_produk = ?, updated_at = CURRENT_TIMESTAMP
           WHERE id_produk = ?`,
          [stockAfter, stockAfter === 0 ? 'habis' : 'tersedia', line.id],
        );
        await connection.query(
          `INSERT INTO riwayat_stok (
             id_produk, jenis_perubahan, jumlah, stok_sebelum, stok_sesudah, keterangan
           ) VALUES (?, 'keluar', ?, ?, ?, ?)`,
          [
            line.id,
            line.jumlah,
            line.stockBefore,
            stockAfter,
            `Reservasi stok pesanan ${nomorPesanan}`,
          ],
        );
      }

      const databasePaymentMethod = values.metodePembayaran === 'cod'
        ? 'cod'
        : 'payment_gateway';
      await connection.query(
        `INSERT INTO pembayaran (
           id_transaksi, metode_pembayaran, jumlah_bayar, status_pembayaran,
           kode_referensi, snap_token
         ) VALUES (?, ?, ?, 'menunggu', NULL, NULL)`,
        [transactionId, databasePaymentMethod, (totalCents / 100).toFixed(2)],
      );

      for (const line of lines) {
        await connection.query(
          `INSERT INTO detail_transaksi (
             id_transaksi, id_produk, jumlah, harga_satuan, subtotal
           ) VALUES (?, ?, ?, ?, ?)`,
          [
            transactionId,
            line.id,
            line.jumlah,
            (line.hargaCents / 100).toFixed(2),
            (line.subtotalCents / 100).toFixed(2),
          ],
        );
      }

      if (values.metode === COURIER_METHOD) {
        await connection.query(
          `INSERT INTO pengiriman (
             id_transaksi, alamat_tujuan, wilayah_tujuan, layanan_kurir,
             ongkos_kirim, status_pengiriman
           ) VALUES (?, ?, ?, ?, ?, 'menunggu')`,
          [
            transactionId,
            values.alamat,
            values.wilayah,
            `${shippingRate.courier_name} ${shippingRate.service}`,
            (shippingCents / 100).toFixed(2),
          ],
        );
      }

      await connection.commit();
      transactionStarted = false;
      return res.status(201).json({
        data: {
          id: transactionId,
          nomor_pesanan: nomorPesanan,
          status: 'Menunggu Pembayaran',
          metode_pembayaran: values.metodePembayaran,
          tanggal: now.toISOString(),
          nama_pemesan: values.nama,
          no_hp: values.noHp,
          catatan: values.catatan,
          metode_penerimaan: values.metode,
          wilayah: values.wilayah,
          alamat_lengkap: values.alamat,
          layanan_kurir: shippingRate
            ? `${shippingRate.courier_name} ${shippingRate.service}`
            : null,
          items: lines.map((line) => ({
            product_id: line.id,
            nama: line.nama,
            harga: line.hargaCents / 100,
            jumlah: line.jumlah,
            subtotal: line.subtotalCents / 100,
          })),
          subtotal: subtotalCents / 100,
          diskon: discountCents / 100,
          ongkir: shippingCents / 100,
          total: totalCents / 100,
          batas_pembayaran: getPaymentDeadlineIso(now, values.metodePembayaran),
          kedaluwarsa_pembayaran: false,
        },
      });
    } catch (error) {
      if (transactionStarted) {
        try {
          await connection.rollback();
        } catch (rollbackError) {
          return next(rollbackError);
        }
      }
      return next(error);
    } finally {
      if (connection && typeof connection.release === 'function') {
        connection.release();
      }
    }
  });

  router.post('/:nomor/pembayaran', async (req, res, next) => {
    if (!paymentClient.isConfigured()) {
      return res.status(503).json({
        message: 'Konfigurasi Midtrans Sandbox belum lengkap di backend/.env.',
      });
    }

    let connection;
    let transactionStarted = false;
    let paymentReference;
    let paymentId;
    let payment;
    try {
      connection = typeof db.getConnection === 'function' ? await db.getConnection() : db;
      if (typeof connection.beginTransaction !== 'function') {
        throw new Error('Koneksi database tidak mendukung transaksi atomik');
      }
      await connection.beginTransaction();
      transactionStarted = true;

      const [orders] = await connection.query(
        `SELECT id_transaksi, kode_transaksi, nama_pelanggan, no_telepon,
                total_bayar, status_transaksi, tanggal_transaksi, stock_reserved,
                (SELECT status_pembayaran
                 FROM pembayaran
                 WHERE id_transaksi = transaksi.id_transaksi
                 ORDER BY id_pembayaran DESC
                 LIMIT 1) AS status_pembayaran,
                (SELECT metode_pembayaran
                 FROM pembayaran
                 WHERE id_transaksi = transaksi.id_transaksi
                 ORDER BY id_pembayaran DESC
                 LIMIT 1) AS metode_pembayaran
         FROM transaksi
         WHERE kode_transaksi = ? AND jenis_transaksi = 'online'
         FOR UPDATE`,
        [req.params.nomor],
      );
      if (!orders.length) {
        await connection.rollback();
        transactionStarted = false;
        return res.status(404).json({ message: 'Pesanan tidak ditemukan.' });
      }

      const order = orders[0];
      if (order.metode_pembayaran === 'cod') {
        await connection.rollback();
        transactionStarted = false;
        return res.status(409).json({
          message: 'Pesanan ini menggunakan COD dan tidak memerlukan pembayaran Midtrans.',
        });
      }
      if (isOrderPaymentExpired(order)) {
        await expireOrderInTransaction(connection, order);
        await connection.commit();
        transactionStarted = false;
        return res.status(409).json({
          code: 'PAYMENT_EXPIRED',
          message: 'Batas waktu pembayaran 24 jam telah berakhir. Pesanan dibatalkan otomatis, silakan checkout ulang.',
        });
      }
      if (order.status_transaksi !== 'menunggu') {
        await connection.rollback();
        transactionStarted = false;
        return res.status(409).json({ message: 'Pesanan ini tidak lagi menunggu pembayaran.' });
      }

      const [existingPayments] = await connection.query(
        `SELECT id_pembayaran, snap_token, kode_referensi
         FROM pembayaran
         WHERE id_transaksi = ? AND metode_pembayaran = 'payment_gateway'
           AND status_pembayaran = 'menunggu'
         ORDER BY id_pembayaran DESC
         LIMIT 1
         FOR UPDATE`,
        [order.id_transaksi],
      );
      if (existingPayments.length) {
        payment = existingPayments[0];
        if (payment.snap_token) {
          await connection.commit();
          transactionStarted = false;
          return res.json({
            data: {
              snap_token: payment.snap_token,
              client_key: paymentClient.getClientKey(),
            },
          });
        }
        if (payment.kode_referensi) {
          await connection.rollback();
          transactionStarted = false;
          return res.status(409).json({
            message: 'Pembayaran sedang disiapkan. Coba beberapa saat lagi.',
          });
        }
        paymentId = payment.id_pembayaran;
      } else {
        const [result] = await connection.query(
          `INSERT INTO pembayaran (
             id_transaksi, metode_pembayaran, jumlah_bayar, status_pembayaran,
             kode_referensi, snap_token
           ) VALUES (?, 'payment_gateway', ?, 'menunggu', NULL, NULL)`,
          [order.id_transaksi, order.total_bayar],
        );
        paymentId = result.insertId;
      }

      paymentReference = `${order.kode_transaksi}-${randomBytes(4).toString('hex')}`;
      await connection.query(
        `UPDATE pembayaran SET kode_referensi = ?
         WHERE id_pembayaran = ? AND status_pembayaran = 'menunggu'`,
        [paymentReference, paymentId],
      );
      await connection.commit();
      transactionStarted = false;

      const baseFrontendUrl = String(process.env.FRONTEND_URL || 'http://localhost:5173')
        .split(',')[0]
        .trim()
        .replace(/\/+$/, '');

      const created = await paymentClient.createTransaction({
        transaction_details: {
          order_id: paymentReference,
          gross_amount: Number(Number(order.total_bayar).toFixed(2)),
        },
        customer_details: {
          first_name: order.nama_pelanggan,
          phone: order.no_telepon,
        },
        callbacks: {
          finish: `${baseFrontendUrl}/pesanan/${encodeURIComponent(order.kode_transaksi)}`,
        },
        expiry: {
          unit: 'hour',
          duration: 24,
        },
      });
      await db.query(
        `UPDATE pembayaran SET snap_token = ?
         WHERE id_pembayaran = ? AND status_pembayaran = 'menunggu'`,
        [created.token, paymentId],
      );
      return res.status(201).json({
        data: {
          snap_token: created.token,
          client_key: paymentClient.getClientKey(),
        },
      });
    } catch (error) {
      if (transactionStarted) {
        try {
          await connection.rollback();
        } catch (rollbackError) {
          return next(rollbackError);
        }
      }
      if (paymentId) {
        try {
          await db.query(
            `UPDATE pembayaran SET status_pembayaran = 'gagal'
             WHERE id_pembayaran = ? AND status_pembayaran = 'menunggu'`,
            [paymentId],
          );
        } catch (updateError) {
          return next(updateError);
        }
      }
      if (Number.isInteger(error.statusCode)) {
        return res.status(error.statusCode).json({ message: error.message });
      }
      return next(error);
    } finally {
      if (connection && typeof connection.release === 'function') {
        connection.release();
      }
    }
  });

  const publicOrderLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Terlalu banyak permintaan. Silakan coba lagi sebentar.' },
  });

  // Pencarian publik riwayat pesanan berdasarkan nomor pesanan atau nomor HP (tanpa login)
  router.get('/riwayat', publicOrderLimiter, async (req, res, next) => {
    try {
      const rawQuery = typeof req.query.q === 'string'
        ? req.query.q
        : (typeof req.query.query === 'string' ? req.query.query : '');
      const trimmed = rawQuery.trim();
      if (trimmed.length < 4) {
        return res.status(422).json({
          message: 'Masukkan nomor pesanan atau nomor HP (minimal 4 karakter).',
          errors: { q: 'Minimal 4 karakter' },
        });
      }

      const cleaned = trimmed.replace(/[\s-]/g, '');
      const phoneVariants = new Set();
      if (/^(\+62|62|0)8\d{6,12}$/.test(cleaned)) {
        const tail = cleaned.startsWith('+62')
          ? cleaned.slice(3)
          : (cleaned.startsWith('62') ? cleaned.slice(2) : cleaned.slice(1));
        phoneVariants.add(`0${tail}`);
        phoneVariants.add(`62${tail}`);
        phoneVariants.add(`+62${tail}`);
      }

      const whereParts = ['UPPER(t.kode_transaksi) = UPPER(?)'];
      const queryParams = [trimmed];
      if (phoneVariants.size > 0) {
        const variants = [...phoneVariants];
        const placeholders = variants.map(() => '?').join(', ');
        whereParts.push(`REPLACE(REPLACE(t.no_telepon, ' ', ''), '-', '') IN (${placeholders})`);
        queryParams.push(...variants);
      }

      const [orders] = await db.query(
        `SELECT t.id_transaksi AS id, t.kode_transaksi AS nomor_pesanan,
                t.status_transaksi AS status, t.tanggal_transaksi AS tanggal,
                t.nama_pelanggan AS nama_pemesan, t.no_telepon AS no_hp,
                t.catatan, t.metode_penerimaan,
                t.alamat_pelanggan AS alamat_lengkap,
                t.subtotal_produk AS subtotal, t.ongkos_kirim AS ongkir,
                t.total_bayar AS total, p.wilayah_tujuan AS wilayah,
                p.layanan_kurir,
                (SELECT COALESCE(SUM(dt.jumlah), 0)
                 FROM detail_transaksi dt
                 WHERE dt.id_transaksi = t.id_transaksi) AS jumlah_item,
                (SELECT pb.status_pembayaran
                 FROM pembayaran pb
                 WHERE pb.id_transaksi = t.id_transaksi
                 ORDER BY pb.id_pembayaran DESC
                 LIMIT 1) AS status_pembayaran,
                (SELECT pb.metode_pembayaran
                 FROM pembayaran pb
                 WHERE pb.id_transaksi = t.id_transaksi
                 ORDER BY pb.id_pembayaran DESC
                 LIMIT 1) AS metode_pembayaran
         FROM transaksi t
         LEFT JOIN pengiriman p ON p.id_transaksi = t.id_transaksi
         WHERE t.jenis_transaksi = 'online' AND (${whereParts.join(' OR ')})
         ORDER BY t.tanggal_transaksi DESC, t.id_transaksi DESC
         LIMIT 20`,
        queryParams,
      );

      const formattedList = [];
      for (const row of orders) {
        let currentRow = row;
        if (isOrderPaymentExpired(currentRow)) {
          const didExpire = await expireSingleOrderIfOverdue(db, currentRow.nomor_pesanan);
          if (didExpire) {
            currentRow = {
              ...currentRow,
              status: 'batal',
              status_pembayaran: 'gagal',
            };
          }
        }
        const formatted = formatOrder(currentRow, []);
        formatted.jumlah_item = Number(currentRow.jumlah_item || 0);
        formatted.no_hp = maskPhone(formatted.no_hp);
        if (formatted.alamat_lengkap) {
          formatted.alamat_lengkap = maskAddress(formatted.alamat_lengkap, formatted.wilayah);
        }
        formattedList.push(formatted);
      }

      return res.json({ data: formattedList });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/:nomor', publicOrderLimiter, async (req, res, next) => {
    try {
      const [orders] = await db.query(
        `SELECT t.id_transaksi AS id, t.kode_transaksi AS nomor_pesanan,
                t.status_transaksi AS status, t.tanggal_transaksi AS tanggal,
                t.nama_pelanggan AS nama_pemesan, t.no_telepon AS no_hp,
                t.catatan, t.metode_penerimaan,
                t.alamat_pelanggan AS alamat_lengkap,
                t.subtotal_produk AS subtotal, t.ongkos_kirim AS ongkir,
                t.total_bayar AS total, p.wilayah_tujuan AS wilayah,
                p.layanan_kurir,
                (SELECT pb.status_pembayaran
                 FROM pembayaran pb
                 WHERE pb.id_transaksi = t.id_transaksi
                 ORDER BY pb.id_pembayaran DESC
                 LIMIT 1) AS status_pembayaran,
                (SELECT pb.metode_pembayaran
                 FROM pembayaran pb
                 WHERE pb.id_transaksi = t.id_transaksi
                 ORDER BY pb.id_pembayaran DESC
                 LIMIT 1) AS metode_pembayaran
         FROM transaksi t
         LEFT JOIN pengiriman p ON p.id_transaksi = t.id_transaksi
         WHERE t.kode_transaksi = ? AND t.jenis_transaksi = 'online'`,
        [req.params.nomor],
      );
      if (!orders.length) {
        return res.status(404).json({ message: 'Pesanan tidak ditemukan' });
      }

      let order = orders[0];

      // Sinkronisasi otomatis dengan Midtrans jika pesanan online masih berstatus menunggu
      if (order.status === 'menunggu' && order.metode_pembayaran !== 'cod') {
        try {
          await syncOrderWithMidtrans(db, paymentClient, req.params.nomor);
          const [refreshedAfterSync] = await db.query(
            `SELECT t.id_transaksi AS id, t.kode_transaksi AS nomor_pesanan,
                    t.status_transaksi AS status, t.tanggal_transaksi AS tanggal,
                    t.nama_pelanggan AS nama_pemesan, t.no_telepon AS no_hp,
                    t.catatan, t.metode_penerimaan,
                    t.alamat_pelanggan AS alamat_lengkap,
                    t.subtotal_produk AS subtotal, t.ongkos_kirim AS ongkir,
                    t.total_bayar AS total, p.wilayah_tujuan AS wilayah,
                    p.layanan_kurir,
                    (SELECT pb.status_pembayaran
                     FROM pembayaran pb
                     WHERE pb.id_transaksi = t.id_transaksi
                     ORDER BY pb.id_pembayaran DESC
                     LIMIT 1) AS status_pembayaran,
                    (SELECT pb.metode_pembayaran
                     FROM pembayaran pb
                     WHERE pb.id_transaksi = t.id_transaksi
                     ORDER BY pb.id_pembayaran DESC
                     LIMIT 1) AS metode_pembayaran
             FROM transaksi t
             LEFT JOIN pengiriman p ON p.id_transaksi = t.id_transaksi
             WHERE t.kode_transaksi = ? AND t.jenis_transaksi = 'online'`,
            [req.params.nomor],
          );
          if (refreshedAfterSync.length) order = refreshedAfterSync[0];
        } catch (syncErr) {
          console.warn('[Orders Detail] Sync Midtrans fallback warning:', syncErr.message);
        }
      }

      if (isOrderPaymentExpired(order)) {
        const didExpire = await expireSingleOrderIfOverdue(db, req.params.nomor);
        if (didExpire) {
          const [refreshed] = await db.query(
            `SELECT t.id_transaksi AS id, t.kode_transaksi AS nomor_pesanan,
                    t.status_transaksi AS status, t.tanggal_transaksi AS tanggal,
                    t.nama_pelanggan AS nama_pemesan, t.no_telepon AS no_hp,
                    t.catatan, t.metode_penerimaan,
                    t.alamat_pelanggan AS alamat_lengkap,
                    t.subtotal_produk AS subtotal, t.ongkos_kirim AS ongkir,
                    t.total_bayar AS total, p.wilayah_tujuan AS wilayah,
                    p.layanan_kurir,
                    (SELECT pb.status_pembayaran
                     FROM pembayaran pb
                     WHERE pb.id_transaksi = t.id_transaksi
                     ORDER BY pb.id_pembayaran DESC
                     LIMIT 1) AS status_pembayaran,
                    (SELECT pb.metode_pembayaran
                     FROM pembayaran pb
                     WHERE pb.id_transaksi = t.id_transaksi
                     ORDER BY pb.id_pembayaran DESC
                     LIMIT 1) AS metode_pembayaran
             FROM transaksi t
             LEFT JOIN pengiriman p ON p.id_transaksi = t.id_transaksi
             WHERE t.kode_transaksi = ? AND t.jenis_transaksi = 'online'`,
            [req.params.nomor],
          );
          if (refreshed.length) order = refreshed[0];
        }
      }
      const [items] = await db.query(
        `SELECT dt.id_produk AS product_id, p.nama_produk AS nama,
                k.nama_kategori AS kategori, p.foto_produk, dt.harga_satuan AS harga,
                dt.jumlah, dt.subtotal
         FROM detail_transaksi dt
         JOIN produk p ON p.id_produk = dt.id_produk
         LEFT JOIN kategori k ON k.id_kategori = p.id_kategori
         WHERE dt.id_transaksi = ?
         ORDER BY dt.id_detail_transaksi`,
        [order.id],
      );
      const formatted = formatOrder(order, items);
      formatted.no_hp = maskPhone(formatted.no_hp);
      if (formatted.alamat_lengkap) {
        formatted.alamat_lengkap = maskAddress(formatted.alamat_lengkap, formatted.wilayah);
      }
      return res.json({ data: formatted });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}

module.exports = createOrdersRoutes;