import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Search, Plus, Minus, ExternalLink, Utensils } from 'lucide-react';
import { CartItem, MenuItem, Restaurant } from '../types/zeser';
import { sanitizeExternalHttpUrl } from '../utils/safeUrl';

interface RestaurantDetailProps {
  restaurant: Restaurant;
  cart: CartItem[];
  externalCategory?: string;
  externalMenuQuery?: string;
  onBack: () => void;
  onAddItem: (item: MenuItem, restaurant: Restaurant) => void;
  onUpdateQuantity: (itemId: string, delta: number) => void;
}

export const RestaurantDetail: React.FC<RestaurantDetailProps> = ({
  restaurant,
  cart,
  externalCategory,
  externalMenuQuery,
  onBack,
  onAddItem,
  onUpdateQuantity,
}) => {
  const [menuQuery, setMenuQuery] = useState(externalMenuQuery || '');
  const [activeCategory, setActiveCategory] = useState(externalCategory || 'All');

  useEffect(() => {
    setActiveCategory(externalCategory || 'All');
    setMenuQuery(externalMenuQuery || '');
  }, [restaurant.id, externalCategory, externalMenuQuery]);

  const categories = useMemo(() => {
    const cats = Array.from(new Set(restaurant.menu.map((m) => m.category)));
    return ['All', ...cats];
  }, [restaurant.menu]);

  const filteredMenu = useMemo(() => {
    const q = menuQuery.trim().toLowerCase();
    return restaurant.menu.filter((item) => {
      const catOk =
        activeCategory === 'All' ||
        item.category.toLowerCase() === activeCategory.toLowerCase();
      const qOk =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [restaurant.menu, activeCategory, menuQuery]);

  const getItemQty = (itemId: string): number => {
    const found = cart.find(
      (c) => c.menuItem.id === itemId && c.restaurantId === restaurant.id
    );
    return found ? found.quantity : 0;
  };

  return (
    <div className="space-y-6">
      {/* Header & Back Navigation */}
      <div className="rounded-3xl bg-white border border-[#0B1324]/10 p-6 sm:p-8">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#0B1324]/80 hover:text-[#0B1324] transition-colors min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8920C]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to restaurant discovery</span>
        </button>

        <div className="mt-4 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#B46905]">
              {restaurant.source === 'openstreetmap'
                ? 'OpenStreetMap Listing (ODbL)'
                : 'Sample Demo Restaurant'}
            </p>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0B1324]">
              {restaurant.name}
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-[#0B1324]/75">
              <span>{restaurant.cuisine}</span>
              {typeof restaurant.distanceKm === 'number' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{restaurant.distanceKm} km</span>
                </>
              )}
              {restaurant.dietVegetarian && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[#15803D]">
                    Veg: {restaurant.dietVegetarian}
                  </span>
                </>
              )}
              {restaurant.openingSummary && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#0B1324]/75">{restaurant.openingSummary}</span>
                </>
              )}
              {restaurant.phone && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{restaurant.phone}</span>
                </>
              )}
            </div>
            <p className="mt-1.5 text-xs sm:text-sm text-[#0B1324]/65">{restaurant.address}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {sanitizeExternalHttpUrl(restaurant.website) && (
              <a
                href={sanitizeExternalHttpUrl(restaurant.website)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-[#0B1324]/15 bg-[#FAF7F2] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#0B1324] hover:bg-[#F2ECE1] transition-colors min-h-[42px] whitespace-nowrap"
              >
                <span>Website</span>
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
              </a>
            )}
            {sanitizeExternalHttpUrl(restaurant.osmUrl) && (
              <a
                href={sanitizeExternalHttpUrl(restaurant.osmUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-[#0B1324]/15 bg-[#FAF7F2] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#0B1324] hover:bg-[#F2ECE1] transition-colors min-h-[42px] whitespace-nowrap"
              >
                <span>Open in OpenStreetMap</span>
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>

        {/* Honest Menu Source Disclosure */}
        <div className="mt-5 rounded-xl bg-[#F2ECE1] px-4 py-3 text-xs sm:text-sm text-[#0B1324]/80">
          Sample Menu Preview: Live restaurant POS menus are not available from OpenStreetMap;
          dishes and INR prices below are clearly labelled sample items for testing voice and cart
          ordering.
        </div>

        {/* Menu Search & Category Tabs */}
        <div className="mt-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <Search
              className="w-4 h-4 text-[#0B1324]/45 absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <label htmlFor="zeser-menu-search" className="sr-only">
              Search menu items
            </label>
            <input
              id="zeser-menu-search"
              type="text"
              value={menuQuery}
              onChange={(e) => setMenuQuery(e.target.value)}
              placeholder="Search dishes (e.g. biryani, dosa, Coke)..."
              className="w-full rounded-xl border border-[#0B1324]/20 bg-[#FAF7F2] pl-10 pr-4 py-2.5 text-sm text-[#0B1324] placeholder:text-[#0B1324]/45 focus:border-[#0B1324] focus:outline-none min-h-[42px]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors min-h-[36px] whitespace-nowrap ${
                  activeCategory.toLowerCase() === cat.toLowerCase()
                    ? 'bg-[#0B1324] text-[#FAF7F2]'
                    : 'bg-[#FAF7F2] text-[#0B1324]/75 hover:bg-[#F2ECE1]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Menu Grid */}
      {filteredMenu.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#0B1324]/10 p-8 text-center">
          <p className="font-display font-bold text-base text-[#0B1324]">
            No menu items match {menuQuery ? `"${menuQuery}"` : activeCategory}
          </p>
          <button
            type="button"
            onClick={() => {
              setMenuQuery('');
              setActiveCategory('All');
            }}
            className="mt-3 rounded-xl bg-[#0B1324] px-4 py-2 text-xs font-semibold text-[#FAF7F2]"
          >
            Show all items
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredMenu.map((item) => {
            const qty = getItemQty(item.id);
            return (
              <div
                key={item.id}
                className="rounded-2xl bg-white border border-[#0B1324]/10 p-4 sm:p-5 flex gap-4 justify-between items-stretch"
              >
                <div className="flex-1 flex flex-col justify-between min-w-0">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#0B1324]/65">
                      <span>{item.category}</span>
                      {typeof item.isVeg === 'boolean' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-semibold ${
                              item.isVeg ? 'text-[#15803D]' : 'text-[#9A3412]'
                            }`}
                          >
                            {item.isVeg ? 'Vegetarian' : 'Non-Veg'}
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="mt-1 font-display text-base sm:text-lg font-bold text-[#0B1324]">
                      {item.name}
                    </h3>
                    <p className="mt-1 text-xs sm:text-sm text-[#0B1324]/70 line-clamp-2">
                      {item.description}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-3">
                    <span className="font-mono text-base font-semibold text-[#0B1324] tabular-nums">
                      ₹{item.priceInr}
                    </span>

                    {qty === 0 ? (
                      <button
                        type="button"
                        onClick={() => onAddItem(item, restaurant)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5A623] px-4 py-2 text-xs sm:text-sm font-semibold text-[#0B1324] hover:bg-[#e59817] transition-colors min-h-[40px] whitespace-nowrap"
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                        <span>Add</span>
                      </button>
                    ) : (
                      <div className="inline-flex items-center gap-2 rounded-xl bg-[#0B1324] text-[#FAF7F2] px-2 py-1 min-h-[40px]">
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(item.id, -1)}
                          aria-label={`Decrease quantity of ${item.name}`}
                          className="p-1.5 hover:text-[#F5A623] transition-colors"
                        >
                          <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <span className="font-mono text-sm font-semibold tabular-nums min-w-[1.5ch] text-center">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(item.id, 1)}
                          aria-label={`Increase quantity of ${item.name}`}
                          className="p-1.5 hover:text-[#F5A623] transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Resilient Dish Thumbnail */}
                <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-xl overflow-hidden bg-[#F2ECE1] shrink-0 flex items-center justify-center">
                  {item.image ? (
                    <img
                      src={item.image}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Utensils className="w-6 h-6 text-[#0B1324]/30" aria-hidden="true" />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
