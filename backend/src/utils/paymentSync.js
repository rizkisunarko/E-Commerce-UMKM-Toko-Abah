const { isOrderPaymentExpired, expireOrderInTransaction } = require('./orderExpiration');

function notificationStatus(transactionStatus, fraudStatus) {
  if (
    transactionStatus === 'settlement' ||
    (transactionStatus === 'capture' && fraudStatus === 'accept')
  ) {
    return 'berhasil';
  }
  if (
    transactionStatus === 'pending' ||
    (transactionStatus === 'capture' && fraudStatus === 'challenge')
  ) {
    return 'menunggu';
  }
  if (
    transactionStatus === 'deny' ||
    (transactionStatus === 'capture' && fraudStatus === 'deny') ||
    ['cancel', 'expire', 'failure'].includes(transactionStatus)
  ) {
    return 'gagal';
  }
  return null;
}

/**
 * Memproses update pembayaran pesanan menjadi berhasil / gagal secara atomik.
 */
async function processPaymentStatusUpdate(connection, payment, status, rawStatus) {
  if (payment.status_pembayaran !== 'menunggu' || payment.status_transaksi !== 'menunggu') {
    return false;
  }

  if (status === 'berhasil') {
    let stockReservedNow = Number(payment.stock_reserved) === 1;
    if (!stockReservedNow) {
      const [deductedRows] = await connection.query(
        `SELECT id_riwayat FROM riwayat_stok
         WHERE jenis_perubahan = 'keluar' AND keterangan LIKE ?
         LIMIT 1`,
        [`%${payment.kode_transaksi}%`],
      );

      if (!deductedRows.length) {
        const [items] = await connection.query(
          `SELECT id_produk, jumlah
           FROM detail_transaksi
           WHERE id_transaksi = ?
           ORDER BY id_produk`,
          [payment.id_transaksi],
        );

        for (const item of items) {
          const [productRows] = await connection.query(
            'SELECT id_produk, jumlah_stok FROM produk WHERE id_produk = ? FOR UPDATE',
            [item.id_produk],
          );
          if (!productRows.length) continue;

          const stockBefore = Number(productRows[0].jumlah_stok);
          const requested = Number(item.jumlah);
          const deducted = Math.min(Math.max(0, stockBefore), requested);
          const stockAfter = Math.max(0, stockBefore - requested);

          let keterangan = `Pembayaran pesanan ${payment.kode_transaksi}`;
          if (stockBefore < requested) {
            console.warn(
              `[PERINGATAN STOK] Stok kurang untuk pesanan ${payment.kode_transaksi} (produk #${item.id_produk}): diminta ${requested}, tersedia ${stockBefore}`,
            );
            keterangan = `PERINGATAN: Stok kurang saat pembayaran pesanan ${payment.kode_transaksi} (diminta ${requested}, tersedia ${stockBefore})`;
          }

          await connection.query(
            `UPDATE produk
             SET jumlah_stok = ?, status_produk = ?, updated_at = CURRENT_TIMESTAMP
             WHERE id_produk = ?`,
            [stockAfter, stockAfter === 0 ? 'habis' : 'tersedia', item.id_produk],
          );
          await connection.query(
            `INSERT INTO riwayat_stok (
               id_produk, id_admin, jenis_perubahan, jumlah, stok_sebelum, stok_sesudah, keterangan
             ) VALUES (?, NULL, 'keluar', ?, ?, ?, ?)`,
            [item.id_produk, deducted, stockBefore, stockAfter, keterangan],
          );
        }
      }
      stockReservedNow = true;
    }

    await connection.query(
      `UPDATE pembayaran
       SET status_pembayaran = 'berhasil', tanggal_pembayaran = CURRENT_TIMESTAMP
       WHERE id_pembayaran = ? AND status_pembayaran = 'menunggu'`,
      [payment.id_pembayaran],
    );
    await connection.query(
      `UPDATE pembayaran SET status_pembayaran = 'gagal'
       WHERE id_transaksi = ? AND id_pembayaran <> ?
         AND status_pembayaran = 'menunggu'`,
      [payment.id_transaksi, payment.id_pembayaran],
    );
    await connection.query(
      `UPDATE transaksi SET status_transaksi = 'dibayar', stock_reserved = ?
       WHERE id_transaksi = ? AND jenis_transaksi = 'online'
         AND status_transaksi = 'menunggu'`,
      [stockReservedNow ? 1 : 0, payment.id_transaksi],
    );
    return true;
  }

  if (status === 'gagal') {
    if (rawStatus === 'expire' || isOrderPaymentExpired(payment)) {
      await expireOrderInTransaction(connection, payment, { force: true });
    } else {
      await connection.query(
        `UPDATE pembayaran SET status_pembayaran = 'gagal'
         WHERE id_pembayaran = ? AND status_pembayaran = 'menunggu'`,
        [payment.id_pembayaran],
      );
    }
    return true;
  }

  return false;
}

/**
 * Sinkronisasi status transaksi dari Midtrans API jika masih berstatus menunggu pembayaran.
 */
async function syncOrderWithMidtrans(db, paymentClient, kodeTransaksi) {
  if (!db || !paymentClient || typeof paymentClient.getTransactionStatus !== 'function' || !kodeTransaksi) {
    return null;
  }

  let connection;
  try {
    connection = typeof db.getConnection === 'function' ? await db.getConnection() : db;
    const [rows] = await connection.query(
      `SELECT p.id_pembayaran, p.id_transaksi, p.status_pembayaran, p.metode_pembayaran,
              p.jumlah_bayar, p.kode_referensi, t.status_transaksi, t.kode_transaksi,
              t.stock_reserved, t.tanggal_transaksi
       FROM transaksi t
       JOIN pembayaran p ON p.id_transaksi = t.id_transaksi
       WHERE t.kode_transaksi = ? AND t.jenis_transaksi = 'online'
       ORDER BY p.id_pembayaran DESC
       LIMIT 1`,
      [kodeTransaksi],
    );

    if (!rows.length) return null;
    const payment = rows[0];

    // Hanya sinkronkan jika masih menunggu dan memiliki kode referensi pembayaran gateway
    if (payment.status_transaksi !== 'menunggu' || !payment.kode_referensi) {
      return payment;
    }

    const midtransRes = await paymentClient.getTransactionStatus(payment.kode_referensi);
    if (!midtransRes || !midtransRes.transaction_status) {
      return payment;
    }

    const status = notificationStatus(midtransRes.transaction_status, midtransRes.fraud_status);
    if (status === 'berhasil' || status === 'gagal') {
      let started = false;
      try {
        if (typeof connection.beginTransaction === 'function') {
          await connection.beginTransaction();
          started = true;
        }
        await processPaymentStatusUpdate(connection, payment, status, midtransRes.transaction_status);
        if (started) {
          await connection.commit();
        }
        console.log(`[Midtrans Auto-Sync] Status pesanan ${kodeTransaksi} berhasil disinkronkan: ${status}`);
      } catch (err) {
        if (started) {
          try { await connection.rollback(); } catch {}
        }
        console.error(`[Midtrans Auto-Sync] Gagal update pesanan ${kodeTransaksi}:`, err.message);
      }
    }

    return payment;
  } catch (err) {
    console.error(`[Midtrans Auto-Sync] Error cek status pesanan ${kodeTransaksi}:`, err.message);
    return null;
  } finally {
    if (connection && typeof connection.release === 'function') {
      connection.release();
    }
  }
}

module.exports = {
  notificationStatus,
  processPaymentStatusUpdate,
  syncOrderWithMidtrans,
};
