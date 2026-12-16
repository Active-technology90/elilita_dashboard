
import { Package, AlertTriangle, CheckCircle2, Plus } from "lucide-react";

type Product = {
  id: number;
  name: string;
  stock: number;
};

type StockSummaryCardProps = {
  products: Product[];
  onAddStock?: (product: Product) => void;
};

export const StockSummaryCard = ({
  products,
  onAddStock,
}: StockSummaryCardProps) => {
  const outOfStock = products.filter(
    (product) => product.stock === 0
  );

  const inStock = products.filter(
    (product) => product.stock > 0
  );

  return (
    <div className="h-full rounded-xl border border-secondary/10 bg-white p-4 shadow-sm sm:p-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-secondary/10">
            <Package className="h-5 w-5 text-secondary" />
          </div>

          <div>
            <h3 className="text-sm font-bold text-gray-900">
              Product Stock
            </h3>
            <p className="text-[10px] text-gray-500">
              Inventory overview
            </p>
          </div>
        </div>

        <span className="text-xl font-extrabold text-gray-900">
          {products.length}
        </span>
      </div>

      {/* Stock totals */}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-red-100 bg-red-50/70 p-3">
          <div className="flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 text-red-600" />
            <span className="text-[10px] font-semibold text-red-700">
              Out of Stock
            </span>
          </div>

          <p className="mt-1 text-2xl font-extrabold text-red-600">
            {outOfStock.length}
          </p>
        </div>

        <div className="rounded-lg border border-emerald-100 bg-emerald-50/70 p-3">
          <div className="flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            <span className="text-[10px] font-semibold text-emerald-700">
              In Stock
            </span>
          </div>

          <p className="mt-1 text-2xl font-extrabold text-emerald-600">
            {inStock.length}
          </p>
        </div>
      </div>

      {/* Products needing stock */}
      {outOfStock.length > 0 && (
        <div className="mt-4 border-t border-gray-100 pt-3">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-bold text-gray-800">
              Needs Stock
            </p>

            <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-600">
              {outOfStock.length} products
            </span>
          </div>

          <div className="max-h-32 space-y-2 overflow-y-auto">
            {outOfStock.slice(0, 4).map((product) => (
              <div
                key={product.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-red-100 bg-red-50/40 px-2.5 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-gray-800">
                    {product.name}
                  </p>
                  <p className="text-[10px] font-medium text-red-600">
                    Stock: 0
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onAddStock?.(product)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-red-600 px-2 py-1.5 text-[10px] font-bold text-white transition hover:bg-red-700"
                >
                  <Plus className="h-3 w-3" />
                  Add Stock
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
