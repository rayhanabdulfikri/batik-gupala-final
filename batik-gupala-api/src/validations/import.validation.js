import { z } from "zod";
import { IMPORT_SOURCE_TYPES } from "../constants.js";
import {
  countOrZero,
  idString,
  optionalText,
  quantity,
  requiredText,
  rupiah,
  rupiahOrZero,
  slashDate,
  wibDateTime,
} from "./helpers.js";

// ---------- request upload ----------
export const createImportBody = z.object({
  sourceType: z.enum(IMPORT_SOURCE_TYPES, {
    error: `sourceType harus salah satu dari: ${IMPORT_SOURCE_TYPES.join(", ")}`,
  }),
});

export const importIdParams = z.object({ id: z.uuid("ID impor tidak valid") });

// ---------- baris CSV "Semua pesanan" (OrderSKUList) ----------
// Kolom yang tidak tercantum (Recipient, Phone #, Detail Address, Buyer Username, dst.)
// otomatis dibuang oleh zod, jadi data pribadi pembeli tidak pernah sampai ke database.
// Catatan: baris ke-2 file asli berisi deskripsi kolom, bukan data -> lewati di parser.
export const ORDER_REQUIRED_HEADERS = [
  "Order ID",
  "Order Status",
  "SKU ID",
  "Product Name",
  "Quantity",
  "SKU Subtotal After Discount",
  "Order Amount",
  "Created Time",
];

export const tiktokOrderRowSchema = z
  .object({
    "Order ID": idString,
    "Order Status": requiredText,
    "Order Substatus": optionalText,
    "Cancelation/Return Type": optionalText,
    "Normal or Pre-order": optionalText,
    "SKU ID": idString,
    "Seller SKU": optionalText,
    "Product Name": requiredText,
    Variation: optionalText,
    Quantity: quantity,
    "Sku Quantity of return": countOrZero,
    "SKU Unit Original Price": rupiah,
    "SKU Subtotal Before Discount": rupiah,
    "SKU Platform Discount": rupiahOrZero,
    "SKU Seller Discount": rupiahOrZero,
    "SKU Subtotal After Discount": rupiah,
    "Shipping Fee After Discount": rupiahOrZero,
    "Original Shipping Fee": rupiahOrZero,
    "Order Refund Amount": rupiahOrZero,
    "Order Amount": rupiah,
    "Created Time": wibDateTime(true),
    "Paid Time": wibDateTime(false),
    "Shipped Time": wibDateTime(false),
    "Delivered Time": wibDateTime(false),
    "Cancelled Time": wibDateTime(false),
    "Cancel By": optionalText,
    "Cancel Reason": optionalText,
    "Fulfillment Type": optionalText,
    "Shipping Provider Name": optionalText,
    "Delivery Option": optionalText,
    Province: optionalText,
    "Regency and City": optionalText,
    "Payment Method": optionalText,
    "Purchase Channel": optionalText,
    "Order Channel": optionalText,
    "Product Category": optionalText,
  })
  .superRefine((r, ctx) => {
    if (r["Sku Quantity of return"] > r.Quantity) {
      ctx.addIssue({
        code: "custom",
        path: ["Sku Quantity of return"],
        message: "Jumlah retur tidak boleh melebihi Quantity",
      });
    }
  })
  .transform((r) => ({
    product: {
      sku_id: r["SKU ID"],
      seller_sku: r["Seller SKU"],
      product_name: r["Product Name"],
      variation: r.Variation,
      category: r["Product Category"],
    },
    order: {
      order_id: r["Order ID"],
      status: r["Order Status"],
      substatus: r["Order Substatus"],
      cancel_return_type: r["Cancelation/Return Type"],
      order_type:
        r["Normal or Pre-order"]?.toLowerCase() === "pre-order" ? "preorder" : "normal",
      purchase_channel: r["Purchase Channel"],
      order_channel: r["Order Channel"],
      payment_method: r["Payment Method"],
      fulfillment_type: r["Fulfillment Type"],
      shipping_provider: r["Shipping Provider Name"],
      delivery_option: r["Delivery Option"],
      province: r.Province,
      city: r["Regency and City"],
      order_amount: r["Order Amount"],
      shipping_fee_after_discount: r["Shipping Fee After Discount"],
      original_shipping_fee: r["Original Shipping Fee"],
      order_refund_amount: r["Order Refund Amount"],
      created_at: r["Created Time"],
      paid_at: r["Paid Time"],
      shipped_at: r["Shipped Time"],
      delivered_at: r["Delivered Time"],
      cancelled_at: r["Cancelled Time"],
      cancel_by: r["Cancel By"],
      cancel_reason: r["Cancel Reason"],
    },
    item: {
      order_id: r["Order ID"],
      sku_id: r["SKU ID"],
      quantity: r.Quantity,
      return_quantity: r["Sku Quantity of return"],
      unit_price: r["SKU Unit Original Price"],
      subtotal_before_disc: r["SKU Subtotal Before Discount"],
      platform_discount: r["SKU Platform Discount"],
      seller_discount: r["SKU Seller Discount"],
      subtotal_after_disc: r["SKU Subtotal After Discount"],
    },
  }));

// ---------- baris CSV "Pendapatan > Detail pesanan" ----------
export const INCOME_REQUIRED_HEADERS = [
  "ID Pesanan/Penyesuaian",
  "Jenis transaksi",
  "Jumlah penyelesaian pembayaran",
  "Total Pendapatan",
];

export const tiktokIncomeRowSchema = z
  .object({
    "ID Pesanan/Penyesuaian": idString,
    "Jenis transaksi": requiredText,
    "Waktu pemesanan": slashDate(false),
    "Waktu pembayaran pesanan": slashDate(false),
    "Mata uang": optionalText,
    "Jumlah penyelesaian pembayaran": rupiahOrZero,
    "Total Pendapatan": rupiah,
    "Subtotal setelah diskon penjual": rupiahOrZero,
    "Subtotal sebelum diskon": rupiahOrZero,
    "Diskon penjual": rupiahOrZero,
    "Biaya produk sesuai jarak dari Program Horison+": rupiahOrZero,
    "Total pengembalian dana setelah diskon": rupiahOrZero,
    "Total pengembalian dana sebelum diskon": rupiahOrZero,
    "Pengembalian dana diskon penjual": rupiahOrZero,
    "Total Biaya": rupiahOrZero,
    "Biaya komisi platform": rupiahOrZero,
    "Biaya layanan pre-order": rupiahOrZero,
    "Biaya layanan Mall": rupiahOrZero,
    "Biaya Pembayaran": rupiahOrZero,
    "Credit card installment - Handling fee": rupiahOrZero,
    Ongkir: rupiahOrZero,
    "Ongkir yang ditalangi penyedia jasa logistik": rupiahOrZero,
    "Ongkir penggantian (ditanggung pembeli)": rupiahOrZero,
    "Ongkir penukaran (ditanggung pembeli)": rupiahOrZero,
  })
  .transform((r) => ({
    reference_id: r["ID Pesanan/Penyesuaian"],
    transaction_type: r["Jenis transaksi"],
    order_date: r["Waktu pemesanan"],
    payment_date: r["Waktu pembayaran pesanan"],
    currency: r["Mata uang"] ?? "IDR",
    settlement_amount: r["Jumlah penyelesaian pembayaran"],
    total_revenue: r["Total Pendapatan"],
    subtotal_after_seller_discount: r["Subtotal setelah diskon penjual"],
    subtotal_before_discount: r["Subtotal sebelum diskon"],
    seller_discount: r["Diskon penjual"],
    horizon_distance_product_fee: r["Biaya produk sesuai jarak dari Program Horison+"],
    refund_after_discount: r["Total pengembalian dana setelah diskon"],
    refund_before_discount: r["Total pengembalian dana sebelum diskon"],
    refund_seller_discount: r["Pengembalian dana diskon penjual"],
    total_fees: r["Total Biaya"],
    platform_commission_fee: r["Biaya komisi platform"],
    preorder_service_fee: r["Biaya layanan pre-order"],
    mall_service_fee: r["Biaya layanan Mall"],
    payment_fee: r["Biaya Pembayaran"],
    installment_handling_fee: r["Credit card installment - Handling fee"],
    shipping_fee: r.Ongkir,
    logistics_advanced_shipping_fee: r["Ongkir yang ditalangi penyedia jasa logistik"],
    replacement_shipping_buyer: r["Ongkir penggantian (ditanggung pembeli)"],
    exchange_shipping_buyer: r["Ongkir penukaran (ditanggung pembeli)"],
  }));

// Dipakai worker RabbitMQ nanti: pilih skema & header wajib berdasarkan sourceType.
export const IMPORT_SOURCES = {
  orders: { schema: tiktokOrderRowSchema, requiredHeaders: ORDER_REQUIRED_HEADERS },
  income: { schema: tiktokIncomeRowSchema, requiredHeaders: INCOME_REQUIRED_HEADERS },
};
