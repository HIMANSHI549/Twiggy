import { cuisineCategories } from "@/lib/placeholder-data";

export function CategoryGrid() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {cuisineCategories.map((category) => (
        <div
          key={category.name}
          className="rounded-[1.35rem] border border-[#e5dacd] bg-[#fffaf5] p-4 text-center transition-colors hover:border-[#e75b38]/50 hover:bg-white"
        >
          <span aria-hidden="true" className="text-2xl">{category.icon}</span>
          <p className="mt-2 text-sm font-semibold text-[#3c3733]">
            {category.name}
          </p>
        </div>
      ))}
    </div>
  );
}
