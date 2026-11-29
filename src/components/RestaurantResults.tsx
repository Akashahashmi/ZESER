import React, { useState } from 'react';
import {
  Map as MapIcon,
  List,
  Search,
  ExternalLink,
  ChevronRight,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { Restaurant, UserLocation } from '../types/zeser';
import { RestaurantMap } from './RestaurantMap';
import { sanitizeExternalHttpUrl } from '../utils/safeUrl';

interface RestaurantResultsProps {
  restaurants: Restaurant[];
  isLoading: boolean;
  dataSourceNotice: string | null;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  onExecuteSearch: (opts?: {
    query?: string;
    vegetarianOnly?: boolean;
    affordableOnly?: boolean;
    openNowOnly?: boolean;
  }) => void;
  vegetarianOnly: boolean;
  affordableOnly: boolean;
  openNowOnly: boolean;
  onSelectRestaurant: (restaurant: Restaurant) => void;
  selectedRestaurantId: string | null;
  location: UserLocation | null;
}

export const RestaurantResults: React.FC<RestaurantResultsProps> = ({
  restaurants,
  isLoading,
  dataSourceNotice,
  searchQuery,
  onSearchQueryChange,
  onExecuteSearch,
  vegetarianOnly,
  affordableOnly,
  openNowOnly,
  onSelectRestaurant,
  selectedRestaurantId,
  location,
}) => {
  const [showMap, setShowMap] = useState(true);
  const topFive = restaurants.slice(0, 5);
  const hasDemoResults = topFive.some((r) => r.source === 'demo');
  const hasOsmResults = topFive.some((r) => r.source === 'openstreetmap');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onExecuteSearch({ query: searchQuery });
  };

  return (
    <div className="space-y-5">
      {/* Search & Interactive Filter Bar */}
      <div className="rounded-2xl bg-white border border-[#0B1324]/10 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <form onSubmit={handleSubmit} className="flex-1 flex flex-col sm:flex-row gap-2.5">
            <label htmlFor="zeser-restaurant-search" className="sr-only">
              Search dishes or restaurants
            </label>
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-[#0B1324]/45 absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                id="zeser-restaurant-search"
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                placeholder="Search biryani, dosa, thali, or restaurant name..."
                className="w-full rounded-xl border border-[#0B1324]/20 bg-[#FAF7F2] pl-10 pr-4 py-2.5 text-sm text-[#0B1324] placeholder:text-[#0B1324]/45 focus:border-[#0B1324] focus:outline-none min-h-[44px]"
              />
            </div>
            <button
              type="submit"
              disabled={isLoading}
              className="rounded-xl bg-[#0B1324] px-5 py-2.5 text-sm font-semibold text-[#FAF7F2] hover:bg-[#172542] disabled:opacity-60 transition-colors min-h-[44px] whitespace-nowrap shrink-0"
            >
              Search
            </button>
          </form>

          <button
            type="button"
            onClick={() => setShowMap((prev) => !prev)}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#0B1324]/15 bg-[#FAF7F2] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#0B1324] hover:bg-[#F2ECE1] transition-colors min-h-[44px] whitespace-nowrap shrink-0"
          >
            {showMap ? (
              <>
                <List className="w-4 h-4" aria-hidden="true" />
                <span>Hide map</span>
              </>
            ) : (
              <>
                <MapIcon className="w-4 h-4" aria-hidden="true" />
                <span>Show map</span>
              </>
            )}
          </button>
        </div>

        {/* Functional Filter Controls */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() =>
              onExecuteSearch({
                vegetarianOnly: !vegetarianOnly,
              })
            }
            aria-pressed={vegetarianOnly}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors min-h-[36px] ${
              vegetarianOnly
                ? 'bg-[#15803D] text-white'
                : 'bg-[#FAF7F2] text-[#0B1324]/80 border border-[#0B1324]/15 hover:bg-[#F2ECE1]'
            }`}
          >
            Vegetarian
          </button>

          <button
            type="button"
            onClick={() =>
              onExecuteSearch({
                affordableOnly: !affordableOnly,
              })
            }
            aria-pressed={affordableOnly}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors min-h-[36px] ${
              affordableOnly
                ? 'bg-[#0B1324] text-[#FAF7F2]'
                : 'bg-[#FAF7F2] text-[#0B1324]/80 border border-[#0B1324]/15 hover:bg-[#F2ECE1]'
            }`}
          >
            Affordable
          </button>

          <button
            type="button"
            onClick={() =>
              onExecuteSearch({
                openNowOnly: !openNowOnly,
              })
            }
            aria-pressed={openNowOnly}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors min-h-[36px] ${
              openNowOnly
                ? 'bg-[#0B1324] text-[#FAF7F2]'
                : 'bg-[#FAF7F2] text-[#0B1324]/80 border border-[#0B1324]/15 hover:bg-[#F2ECE1]'
            }`}
          >
            Hours Listed / Open
          </button>
        </div>
      </div>

      {/* Honest Source Disclosure Notice */}
      {(dataSourceNotice || hasDemoResults) && (
        <div
          role="status"
          className="rounded-xl border border-[#0B1324]/12 bg-[#F2ECE1] px-4 py-3 text-xs sm:text-sm text-[#0B1324]/85 flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-[#B46905] mt-0.5 shrink-0" aria-hidden="true" />
          <p>
            {dataSourceNotice ||
              'Demo Mode: Showing clearly labelled sample restaurants for preview. Sample restaurants are not live businesses and do not claim live opening status.'}
          </p>
        </div>
      )}

      {hasOsmResults && !dataSourceNotice && (
        <div
          role="status"
          className="rounded-xl border border-[#0B1324]/10 bg-white px-4 py-2.5 text-xs text-[#0B1324]/75 flex flex-wrap items-center justify-between gap-2"
        >
          <span>
            Live discovery powered by OpenStreetMap Overpass API. OpenStreetMap provides location,
            cuisine, and community tags; sample menus are paired below for ordering demos.
          </span>
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold underline hover:text-[#0B1324]"
          >
            © OpenStreetMap contributors (ODbL)
          </a>
        </div>
      )}

      {/* Results Split Layout */}
      <div className={`grid grid-cols-1 ${showMap ? 'lg:grid-cols-12' : ''} gap-5 items-start`}>
        {/* Ranked Restaurant List (Max 5) */}
        <div className={showMap ? 'lg:col-span-7 space-y-3' : 'space-y-3'}>
          {isLoading ? (
            <div className="rounded-2xl bg-white border border-[#0B1324]/10 p-10 flex flex-col items-center justify-center text-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#0B1324]" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-[#0B1324]/80">
                Querying OpenStreetMap Overpass &amp; ranking top 5 matches...
              </p>
            </div>
          ) : topFive.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[#0B1324]/10 p-8 text-center">
              <p className="font-display text-lg font-bold text-[#0B1324]">
                No matching restaurants found
              </p>
              <p className="mt-1.5 text-sm text-[#0B1324]/70">
                Try broadening your query, clearing filters, or switching Indian localities.
              </p>
              <button
                type="button"
                onClick={() =>
                  onExecuteSearch({
                    query: 'Indian food',
                    vegetarianOnly: false,
                    affordableOnly: false,
                    openNowOnly: false,
                  })
                }
                className="mt-4 rounded-xl bg-[#0B1324] px-4 py-2.5 text-xs font-semibold text-[#FAF7F2] hover:bg-[#172542]"
              >
                Reset filters
              </button>
            </div>
          ) : (
            topFive.map((restaurant, idx) => {
              const isSelected = restaurant.id === selectedRestaurantId;
              return (
                <article
                  key={restaurant.id}
                  className={`rounded-2xl bg-white border transition-all duration-150 p-5 ${
                    isSelected
                      ? 'border-[#0B1324] shadow-sm'
                      : 'border-[#0B1324]/10 hover:border-[#0B1324]/30 hover:-translate-y-0.5'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-mono text-xs font-semibold text-[#B46905] tabular-nums shrink-0">
                          0{idx + 1}.
                        </span>
                        <h3 className="font-display text-lg font-bold text-[#0B1324] truncate">
                          {restaurant.name}
                        </h3>
                      </div>

                      {/* Unboxed Metadata Line (Zero-Pill Rule, Zero Invented Fields) */}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#0B1324]/70">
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
                        {restaurant.priceLabel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{restaurant.priceLabel}</span>
                          </>
                        )}
                        {restaurant.openingSummary && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#0B1324]/75">{restaurant.openingSummary}</span>
                          </>
                        )}
                        {restaurant.deliveryEstimate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{restaurant.deliveryEstimate}</span>
                          </>
                        )}
                      </div>

                      <p className="text-xs text-[#0B1324]/65">{restaurant.address}</p>
                      <p className="text-sm text-[#0B1324]/85 pt-1">{restaurant.matchReason}</p>
                      {restaurant.rankingCriterion && (
                        <p className="text-[11px] text-[#0B1324]/55">{restaurant.rankingCriterion}</p>
                      )}

                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        {sanitizeExternalHttpUrl(restaurant.osmUrl) && (
                          <a
                            href={sanitizeExternalHttpUrl(restaurant.osmUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#0B1324]/75 hover:text-[#0B1324] underline underline-offset-2"
                          >
                            <span>View on OpenStreetMap</span>
                            <ExternalLink className="w-3 h-3" aria-hidden="true" />
                          </a>
                        )}
                        {restaurant.phone && (
                          <span className="text-xs font-mono text-[#0B1324]/65">
                            Tel: {restaurant.phone}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                      <span className="text-[11px] font-medium text-[#0B1324]/55 whitespace-nowrap">
                        {restaurant.source === 'openstreetmap'
                          ? 'OpenStreetMap Data'
                          : 'Sample Demo'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectRestaurant(restaurant)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1324] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#FAF7F2] hover:bg-[#172542] transition-colors min-h-[42px] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8920C]"
                      >
                        <span>Explore menu</span>
                        <ChevronRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>

        {/* Free OpenStreetMap Interactive Panel */}
        {showMap && (
          <div className="lg:col-span-5 lg:sticky lg:top-24">
            <RestaurantMap
              location={location}
              restaurants={topFive}
              selectedRestaurantId={selectedRestaurantId}
              onSelectRestaurant={onSelectRestaurant}
            />
          </div>
        )}
      </div>
    </div>
  );
};
