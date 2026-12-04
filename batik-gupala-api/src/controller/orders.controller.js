import * as ordersRepository from "../repositories/orders.repository.js";

export async function listOrders(req, res) {
  const { page, limit, status, dateFrom, dateTo } = req.validated.query;

  const { rows, total } = await ordersRepository.findAll({
    status,
    dateFrom,
    dateTo,
    limit,
    offset: (page - 1) * limit,
  });

  res.json({
    data: rows,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
}
