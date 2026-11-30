import type { Product, ProductPlanCategory } from './types';

export const OFFICIAL_PRODUCT_CATEGORIES = ['CCD', 'PW', 'NRC', 'CBB', 'Plateaux', 'PLV', 'OEM-NRM', 'SPARE PART'] as const;
export type ProductCategoryMapping = { original_name: string; official_category: string };
const key = (name: string) => name.trim().toUpperCase();
export function officialCategory(name: string, mappings: ProductCategoryMapping[]) {
  return mappings.find((m) => key(m.original_name) === key(name))?.official_category
    ?? OFFICIAL_PRODUCT_CATEGORIES.find((n) => key(n) === key(name)) ?? name;
}

/** Keep all IDs and financial fields intact; aliases become subcategories, never new plan rows. */
export function harmonizeProductPlan<T extends { products: Product[]; productCategories: ProductPlanCategory[] }>(state: T, mappings: ProductCategoryMapping[]): T {
  let changed = false;
  const normalize = <R extends { name: string; subcategory?: string }>(row: R): R => {
    const name = officialCategory(row.name, mappings);
    if (name === row.name) return row;
    changed = true;
    return { ...row, name, subcategory: row.subcategory || row.name };
  };
  const productCategories = state.productCategories.map(normalize);
  const products = state.products.map((p) => p.erplainMembers?.length ? normalize(p) : p);
  return changed ? { ...state, products, productCategories } : state;
}