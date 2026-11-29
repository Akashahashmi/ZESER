import React from 'react';
import { CheckCircle2, ArrowLeft } from 'lucide-react';
import { CartItem } from '../types/zeser';
import { calculateOrderTotals } from './CartDrawer';

interface OrderConfirmationModalProps {
  isOpen: boolean;
  cart: CartItem[];
  fulfillmentMode: 'delivery' | 'pickup';
  onChangeFulfillmentMode: (mode: 'delivery' | 'pickup') => void;
  isSubmitting?: boolean;
  onConfirm: () => void;
  onGoBack: () => void;
}

export const OrderConfirmationModal: React.FC<OrderConfirmationModalProps> = ({
  isOpen,
  cart,
  fulfillmentMode,
  onChangeFulfillmentMode,
  isSubmitting = false,
  onConfirm,
  onGoBack,
}) => {
  if (!isOpen || cart.length === 0) return null;

  const { subtotalInr, demoDeliveryFeeInr, demoTaxesInr, totalInr } = calculateOrderTotals(
    cart,
    fulfillmentMode
  );
  const restaurantName = cart[0]?.restaurantName || 'Selected Restaurant';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B1324]/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="zeser-confirm-title"
    >
      <div className="w-full max-w-lg rounded-3xl bg-[#FAF7F2] text-[#0B1324] border border-[#0B1324]/15 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="bg-[#0B1324] text-[#FAF7F2] px-6 py-5 shrink-0">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#F5A623]">
            Final Order Summary (Demo Checkout)
          </p>
          <h2 id="zeser-confirm-title" className="mt-1 font-display text-xl sm:text-2xl font-bold">
            Would you like to confirm this order?
          </h2>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs text-[#0B1324]/60">Restaurant</p>
              <p className="font-display text-base font-bold text-[#0B1324]">{restaurantName}</p>
            </div>

            <div className="inline-flex rounded-xl border border-[#0B1324]/15 bg-white p-1">
              <button
                type="button"
                onClick={() => onChangeFulfillmentMode('delivery')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  fulfillmentMode === 'delivery'
                    ? 'bg-[#0B1324] text-[#FAF7F2]'
                    : 'text-[#0B1324]/70 hover:text-[#0B1324]'
                }`}
              >
                Delivery
              </button>
              <button
                type="button"
                onClick={() => onChangeFulfillmentMode('pickup')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  fulfillmentMode === 'pickup'
                    ? 'bg-[#0B1324] text-[#FAF7F2]'
                    : 'text-[#0B1324]/70 hover:text-[#0B1324]'
                }`}
              >
                Pickup (₹0 fee)
              </button>
            </div>
          </div>

          <ul className="divide-y divide-[#0B1324]/10 rounded-2xl bg-white border border-[#0B1324]/10">
            {cart.map((entry) => (
              <li
                key={entry.menuItem.id}
                className="px-4 py-3 flex items-center justify-between gap-3 text-sm"
              >
                <div>
                  <span className="font-mono font-semibold tabular-nums mr-2">
                    {entry.quantity}×
                  </span>
                  <span className="font-medium text-[#0B1324]">{entry.menuItem.name}</span>
                </div>
                <span className="font-mono tabular-nums font-semibold">
                  ₹{entry.menuItem.priceInr * entry.quantity}
                </span>
              </li>
            ))}
          </ul>

          <div className="rounded-2xl bg-white border border-[#0B1324]/10 p-4 space-y-1.5 text-sm">
            <div className="flex justify-between text-[#0B1324]/75">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">₹{subtotalInr}</span>
            </div>
            <div className="flex justify-between text-xs text-[#0B1324]/65">
              <span>
                {fulfillmentMode === 'pickup'
                  ? 'Self-pickup fee'
                  : 'Demo delivery charge (sample rule)'}
              </span>
              <span className="font-mono tabular-nums">₹{demoDeliveryFeeInr}</span>
            </div>
            <div className="flex justify-between text-xs text-[#0B1324]/65">
              <span>Demo GST 5% (sample rule)</span>
              <span className="font-mono tabular-nums">₹{demoTaxesInr}</span>
            </div>
            <div className="pt-2 border-t border-[#0B1324]/10 flex justify-between text-base font-bold">
              <span>Final Total</span>
              <span className="font-mono tabular-nums">₹{totalInr}</span>
            </div>
          </div>

          <p className="text-xs text-[#0B1324]/70">
            No real payment gateway or external restaurant POS dispatch is connected. Confirming
            records a demo summary locally and prevents duplicate submission.
          </p>

          <div className="flex flex-col-reverse sm:flex-row gap-3 pt-1">
            <button
              type="button"
              onClick={onGoBack}
              disabled={isSubmitting}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-[#0B1324]/20 bg-white px-5 py-3 text-sm font-semibold text-[#0B1324] hover:bg-[#F2ECE1] disabled:opacity-50 transition-colors min-h-[46px]"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Go Back</span>
            </button>

            <button
              type="button"
              onClick={onConfirm}
              disabled={isSubmitting || cart.length === 0}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#15803D] px-5 py-3 text-sm font-semibold text-white hover:bg-[#126932] disabled:opacity-50 transition-colors min-h-[46px]"
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>{isSubmitting ? 'Recording...' : 'Confirm Order'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
