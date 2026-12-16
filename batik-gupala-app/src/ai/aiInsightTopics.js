/*
 * AI-PLACEHOLDER: daftar topik dan pemetaan insight ke topik.
 * AI Engineer dapat mengganti berkas ini dengan topik dan isi dari endpoint GET /api/v1/insights.
 * Kontrak: setiap insight berbentuk { key, params, topic } dan topik 'all' menampilkan semuanya.
 */
export const INSIGHT_TOPICS = [
  { value: 'all', label: 'Ringkasan semua' },
  { value: 'revenue', label: 'Pendapatan' },
  { value: 'orders', label: 'Pesanan' },
  { value: 'product', label: 'Produk' },
  { value: 'ads', label: 'Iklan' },
  { value: 'receivables', label: 'Piutang' },
];

const topicRules = [
  { topic: 'ads', match: 'ROAS' },
  { topic: 'orders', match: 'pembatalan' },
  { topic: 'product', match: 'HPP' },
  { topic: 'product', match: 'menyumbang' },
  { topic: 'revenue', match: 'Revenue' },
  { topic: 'receivables', match: 'piutang' },
];

export const getInsightTopic = (insight) => {
  if (insight.topic) {
    return insight.topic;
  }
  const rule = topicRules.find((item) => insight.key.includes(item.match));
  return rule ? rule.topic : 'all';
};

export const filterInsightsByTopic = (insights, topic) => {
  if (topic === 'all') {
    return insights;
  }
  return insights.filter((insight) => getInsightTopic(insight) === topic);
};
