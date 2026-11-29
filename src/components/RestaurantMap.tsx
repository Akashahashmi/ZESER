import React, { useEffect, useState } from 'react';
import { ExternalLink, MapPin } from 'lucide-react';
import { Restaurant, UserLocation } from '../types/zeser';

interface RestaurantMapProps {
  location: UserLocation | null;
  restaurants: Restaurant[];
  selectedRestaurantId: string | null;
  onSelectRestaurant: (restaurant: Restaurant) => void;
}

export const RestaurantMap: React.FC<RestaurantMapProps> = ({
  location,
  restaurants,
  selectedRestaurantId,
  onSelectRestaurant,
}) => {
  const [focusedId, setFocusedId] = useState<string | null>(selectedRestaurantId);

  useEffect(() => {
    if (selectedRestaurantId) {
      setFocusedId(selectedRestaurantId);
    } else if (restaurants.length > 0) {
      setFocusedId(restaurants[0].id);
    } else {
      setFocusedId(null);
    }
  }, [selectedRestaurantId, restaurants]);

  const focusedRestaurant =
    restaurants.find((r) => r.id === focusedId) || restaurants[0] || null;

  const centerLat = focusedRestaurant
    ? focusedRestaurant.lat
    : location
    ? location.lat
    : 12.9716;
  const centerLng = focusedRestaurant
    ? focusedRestaurant.lng
    : location
    ? location.lng
    : 77.6412;

  const delta = 0.012;
  const bbox = `${(centerLng - delta).toFixed(5)},${(centerLat - delta).toFixed(5)},${(
    centerLng + delta
  ).toFixed(5)},${(centerLat + delta).toFixed(5)}`;
  const embedSrc = `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(
    bbox
  )}&layer=mapnik&marker=${centerLat.toFixed(5)},${centerLng.toFixed(5)}`;

  const externalOsmUrl =
    focusedRestaurant?.osmUrl ||
    `https://www.openstreetmap.org/?mlat=${centerLat.toFixed(5)}&mlon=${centerLng.toFixed(
      5
    )}#map=16/${centerLat.toFixed(5)}/${centerLng.toFixed(5)}`;

  return (
    <div className="overflow-hidden rounded-2xl border border-[#0B1324]/15 bg-white">
      <div className="relative h-[290px] sm:h-[320px] w-full bg-[#F2ECE1]">
        <iframe
          title={
            focusedRestaurant
              ? `OpenStreetMap location for ${focusedRestaurant.name}`
              : 'OpenStreetMap restaurant area view'
          }
          src={embedSrc}
          className="h-full w-full border-0"
          loading="lazy"
        />
      </div>

      {/* Interactive Pin Switcher for Top 5 Ranked Places */}
      <div className="p-4 space-y-3 border-t border-[#0B1324]/10">
        {restaurants.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {restaurants.slice(0, 5).map((r, idx) => {
              const isFocused = focusedRestaurant?.id === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setFocusedId(r.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    isFocused
                      ? 'bg-[#0B1324] text-[#F5A623]'
                      : 'bg-[#FAF7F2] text-[#0B1324]/80 border border-[#0B1324]/15 hover:bg-[#F2ECE1]'
                  }`}
                >
                  <span className="font-mono tabular-nums">0{idx + 1}</span>
                  <span className="max-w-[130px] truncate">{r.name}</span>
                </button>
              );
            })}
          </div>
        )}

        {focusedRestaurant && (
          <div className="flex items-center justify-between gap-3 pt-1">
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#0B1324] truncate flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#B46905] shrink-0" aria-hidden="true" />
                <span className="truncate">{focusedRestaurant.name}</span>
              </p>
              <p className="text-xs text-[#0B1324]/65 truncate">
                {focusedRestaurant.cuisine}
                {typeof focusedRestaurant.distanceKm === 'number'
                  ? ` · ${focusedRestaurant.distanceKm} km`
                  : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectRestaurant(focusedRestaurant)}
              className="rounded-xl bg-[#F5A623] px-3.5 py-2 text-xs font-semibold text-[#0B1324] hover:bg-[#e59817] transition-colors whitespace-nowrap shrink-0"
            >
              Open menu
            </button>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#0B1324]/10 text-[11px] text-[#0B1324]/60">
          <span>
            Map data{' '}
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-[#0B1324]"
            >
              © OpenStreetMap contributors
            </a>{' '}
            (ODbL)
          </span>
          <a
            href={externalOsmUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-[#0B1324]/75 hover:text-[#0B1324] underline"
          >
            <span>Full map</span>
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
          </a>
        </div>
      </div>
    </div>
  );
};
