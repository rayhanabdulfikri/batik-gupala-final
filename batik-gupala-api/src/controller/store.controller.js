import { sendSuccess } from "../lib/response.js";
import * as storeRepository from "../repositories/store.repository.js";

// Snapshot lengkap data bisnis dari PostgreSQL untuk DataContext di client.
// Semua tabel dibaca paralel; ukuran data saat ini beberapa ribu baris, masih ringan.
export async function getStore(_req, res) {
  const [
    orders,
    earnings,
    feeSummary,
    withdrawals,
    unsettledData,
    unsettledSnapshots,
    products,
    productListReports,
    productCategories,
    marketingInvoices,
    expenses,
    campaigns,
    importHistory,
    activity,
    dataSource,
  ] = await Promise.all([
    storeRepository.findOrders(),
    storeRepository.findEarnings(),
    storeRepository.findLatestFeeSummary(),
    storeRepository.findWithdrawals(),
    storeRepository.findUnsettled(),
    storeRepository.findUnsettledSnapshots(),
    storeRepository.findProducts(),
    storeRepository.findProductListReports(),
    storeRepository.findCategories(),
    storeRepository.findInvoices(),
    storeRepository.findExpenses(),
    storeRepository.findCampaigns(),
    storeRepository.findImportHistory(),
    storeRepository.findActivity(),
    storeRepository.findDataSource(),
  ]);

  sendSuccess(res, {
    orders,
    earnings,
    feeSummary,
    withdrawals,
    unsettled: unsettledData.records,
    unsettledAt: unsettledData.downloadedAt,
    unsettledSnapshots,
    products,
    productListReports,
    productList: productListReports[0] || null,
    productCategories,
    marketingInvoices,
    expenses,
    campaigns,
    importHistory,
    activity,
    dataSource,
    generatedAt: new Date().toISOString(),
  });
}
