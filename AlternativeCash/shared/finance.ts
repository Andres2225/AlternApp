export const spendingCategories = ["Alimentos", "Bebidas", "Snacks", "Útiles", "Transporte", "Otros"] as const;

export type SpendingCategory = (typeof spendingCategories)[number];
