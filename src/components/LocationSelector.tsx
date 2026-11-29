import React, { useState } from 'react';
import { MapPin, Search, Loader2, Navigation } from 'lucide-react';
import { INDIAN_LOCALITY_PRESETS } from '../data/demoRestaurants';
import { UserLocation } from '../types/zeser';

interface LocationSelectorProps {
  location: UserLocation | null;
  locationPromptVisible: boolean;
  isLocating: boolean;
  locationError: string | null;
  onRequestBrowserLocation: () => void;
  onSelectManualLocation: (address: string) => Promise<void>;
  onSelectPreset: (preset: UserLocation) => void;
}

export const LocationSelector: React.FC<LocationSelectorProps> = ({
  location,
  locationPromptVisible,
  isLocating,
  locationError,
  onRequestBrowserLocation,
  onSelectManualLocation,
  onSelectPreset,
}) => {
  const [manualInput, setManualInput] = useState('');
  const [showManualForm, setShowManualForm] = useState(false);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    await onSelectManualLocation(manualInput.trim());
    setManualInput('');
  };

  return (
    <div className="rounded-2xl bg-white border border-[#0B1324]/10 p-4 sm:p-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 rounded-xl bg-[#F5A623]/15 p-2.5 text-[#B46905] shrink-0">
            <MapPin className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#0B1324]/60">
              Discovery Location
            </p>
            {location ? (
              <p className="mt-0.5 text-sm sm:text-base font-semibold text-[#0B1324]">
                {location.label}
                <span className="ml-2 text-xs font-normal text-[#0B1324]/60">
                  {location.source === 'geolocation'
                    ? '· Live device location'
                    : location.source === 'manual'
                    ? '· Manual area'
                    : '· Sample city hub'}
                </span>
              </p>
            ) : (
              <p className="mt-0.5 text-sm text-[#0B1324]/80">
                Location is needed to discover nearby restaurants and calculate distances.
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onRequestBrowserLocation}
            disabled={isLocating}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0B1324] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#FAF7F2] hover:bg-[#172542] disabled:opacity-60 transition-colors min-h-[42px] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8920C]"
          >
            {isLocating ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#F5A623]" aria-hidden="true" />
            ) : (
              <Navigation className="w-4 h-4 text-[#F5A623]" aria-hidden="true" />
            )}
            <span>{location ? 'Refresh GPS' : 'Use my location'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowManualForm((prev) => !prev)}
            className="inline-flex items-center gap-2 rounded-xl border border-[#0B1324]/15 bg-[#FAF7F2] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#0B1324] hover:bg-[#F2ECE1] transition-colors min-h-[42px] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8920C]"
          >
            <Search className="w-4 h-4" aria-hidden="true" />
            <span>Enter locality</span>
          </button>
        </div>
      </div>

      {/* Permission Explanation or Error Notice */}
      {(locationPromptVisible || locationError) && (
        <div
          role={locationError ? 'alert' : 'status'}
          className={`mt-4 rounded-xl px-4 py-3 text-xs sm:text-sm ${
            locationError
              ? 'bg-amber-50 border border-amber-200 text-amber-950'
              : 'bg-[#FAF7F2] border border-[#0B1324]/10 text-[#0B1324]/80'
          }`}
        >
          {locationError ? (
            <p>{locationError}</p>
          ) : (
            <p>
              ZESER asks for browser location permission only when you choose to find nearby food. If
              you prefer not to share GPS, enter any Indian locality, city, or landmark below.
            </p>
          )}
        </div>
      )}

      {/* Manual Location Fallback Form */}
      {(showManualForm || Boolean(locationError) || !location) && (
        <div className="mt-4 pt-4 border-t border-[#0B1324]/10">
          <form onSubmit={handleManualSubmit} className="flex flex-col sm:flex-row gap-2.5">
            <label htmlFor="zeser-manual-location" className="sr-only">
              Enter locality, city, or landmark
            </label>
            <input
              id="zeser-manual-location"
              type="text"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="Enter locality, city, or landmark (e.g. Indiranagar, Bengaluru)"
              className="flex-1 rounded-xl border border-[#0B1324]/20 bg-[#FAF7F2] px-4 py-2.5 text-sm text-[#0B1324] placeholder:text-[#0B1324]/45 focus:border-[#0B1324] focus:outline-none min-h-[44px]"
            />
            <button
              type="submit"
              disabled={isLocating || !manualInput.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F5A623] px-5 py-2.5 text-sm font-semibold text-[#0B1324] hover:bg-[#e59817] disabled:opacity-50 transition-colors min-h-[44px] whitespace-nowrap shrink-0"
            >
              <span>Set location</span>
            </button>
          </form>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs text-[#0B1324]/60">Quick areas:</span>
            {INDIAN_LOCALITY_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => onSelectPreset(preset)}
                className="rounded-lg border border-[#0B1324]/12 bg-[#FAF7F2] hover:bg-[#F2ECE1] px-2.5 py-1 text-xs font-medium text-[#0B1324] transition-colors"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
