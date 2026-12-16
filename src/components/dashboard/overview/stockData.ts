export type ProductStock = {
  id: number;
  name: string;
  stock: number;
};

export const temporaryProductStocks: ProductStock[] = [
  { id: 1, name: "Product A", stock: 0 },
  { id: 2, name: "Product B", stock: 25 },
  { id: 3, name: "Product C", stock: 5 },
  { id: 4, name: "Product D", stock: 0 },
];