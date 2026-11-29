import React, { useState } from 'react';
import { X, Plus, Minus, Trash2, ShoppingBag, ArrowRight } from 'lucide-react';
import { CartItem, OrderSummary } from '../types/zeser';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cart: CartItem[];
  fulfillmentMode?: 'delivery' | 'pickup';
  onUpdateQuantity: (itemId: string, delta: number) => void;
  onRemoveItem: (itemId: string) => void;
  onClearCart: () => void;
  onRequestOrderConfirmation: () => void;
  confirmedOrder: OrderSummary | null;
  onDismissConfirmedOrder: () => void;
  savedOrders?: OrderSummary[];
  isSignedIn?: boolean;
  onSignIn?: () => void;
  ordersNotice?: string | null;
}

export function calculateOrderTotals(
  cart: CartItem[],
  fulfillmentMode: 'delivery' | 'pickup' = 'delivery'
) {
  const subtotalInr = cart.reduce((sum, item) => sum + item.menuItem.priceInr * item.quantity, 0);
  // Clearly labelled demo fee rules (not live partner charges)
  const demoDeliveryFeeInr = subtotalInr > 0 && fulfillmentMode === 'delivery' ? 35 : 0;
  const demoTaxesInr = subtotalInr > 0 ? Math.round(subtotalInr * 0.05) : 0;
  const totalInr = subtotalInr + demoDeliveryFeeInr + demoTaxesInr;
  return { subtotalInr, demoDeliveryFeeInr, demoTaxesInr, totalInr };
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  cart,
  fulfillmentMode = 'delivery',
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  onRequestOrderConfirmation,
  confirmedOrder,
  onDismissConfirmedOrder,
  savedOrders = [],
  isSignedIn = false,
  onSignIn,
  ordersNotice = null,
}) => {
  const [confirmClear, setConfirmClear] = useState(false);

  if (!isOpen) return null;

  const { subtotalInr, demoDeliveryFeeInr, demoTaxesInr, totalInr } = calculateOrderTotals(
    cart,
    fulfillmentMode
  );
  const restaurantName = cart[0]?.restaurantName;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0B1324]/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Your order cart"
    >
      <div className="w-full max-w-md bg-[#FAF7F2] text-[#0B1324] h-full flex flex-col border-l border-[#0B1324]/15 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#0B1324]/10 bg-white">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#B46905]" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold">Your Order</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cart"
            className="rounded-xl p-2 text-[#0B1324]/70 hover:text-[#0B1324] hover:bg-[#FAF7F2] min-w-[40px] min-h-[40px] flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {confirmedOrder && (
            <div className="rounded-2xl border border-[#15803D]/30 bg-[#15803D]/10 p-5 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#15803D]">
                {confirmedOrder.status}
              </p>
              <h3 className="font-display text-base font-bold text-[#0B1324]">
                Demo Reference #{confirmedOrder.referenceId}
              </h3>
              <p className="text-xs text-[#0B1324]/80 leading-relaxed">
                {confirmedOrder.fulfillmentMode === 'pickup' ? 'Self-pickup' : 'Delivery'} demo
                summary recorded for {confirmedOrder.restaurantName} (₹{confirmedOrder.totalInr}).
                No real payment gateway or external restaurant dispatch is connected.
              </p>
              <button
                type="button"
                onClick={onDismissConfirmedOrder}
                className="mt-2 rounded-lg bg-[#0B1324] px-3 py-1.5 text-xs font-semibold text-[#FAF7F2]"
              >
                Dismiss receipt
              </button>
            </div>
          )}

          {cart.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-[#F2ECE1] flex items-center justify-center text-[#0B1324]/45">
                <ShoppingBag className="w-6 h-6" aria-hidden="true" />
              </div>
              <p className="font-display text-lg font-bold text-[#0B1324]">Your cart is empty</p>
              <p className="text-sm text-[#0B1324]/65 max-w-xs mx-auto">
                Explore a restaurant menu or ask ZESER to add dishes like chicken biryani or masala
                dosa.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-[#0B1324]/60">Ordering from</p>
                  <p className="font-display font-bold text-base text-[#0B1324]">
                    {restaurantName}
                  </p>
                </div>

                {!confirmClear ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="text-xs font-semibold text-[#9A3412] hover:underline"
                  >
                    Clear cart
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClearCart();
                        setConfirmClear(false);
                      }}
                      className="rounded-lg bg-[#9A3412] px-2.5 py-1 text-xs font-semibold text-white"
                    >
                      Confirm clear
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="rounded-lg border border-[#0B1324]/20 px-2.5 py-1 text-xs font-medium"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>

              <ul className="divide-y divide-[#0B1324]/10 rounded-2xl bg-white border border-[#0B1324]/10">
                {cart.map((entry) => (
                  <li key={entry.menuItem.id} className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0B1324] truncate">
                        {entry.menuItem.name}
                      </p>
                      <p className="text-xs font-mono text-[#0B1324]/65 tabular-nums mt-0.5">
                        ₹{entry.menuItem.priceInr} each
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="inline-flex items-center gap-1.5 rounded-lg bg-[#FAF7F2] border border-[#0B1324]/15 px-1.5 py-1">
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(entry.menuItem.id, -1)}
                          aria-label={`Decrease ${entry.menuItem.name}`}
                          className="p-1 hover:text-[#B46905]"
                        >
                          <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <span className="font-mono text-xs font-semibold tabular-nums min-w-[1.5ch] text-center">
                          {entry.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(entry.menuItem.id, 1)}
                          aria-label={`Increase ${entry.menuItem.name}`}
                          className="p-1 hover:text-[#B46905]"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => onRemoveItem(entry.menuItem.id)}
                        aria-label={`Remove ${entry.menuItem.name}`}
                        className="p-2 text-[#0B1324]/50 hover:text-[#9A3412] transition-colors"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>

              {/* Charges Breakdown */}
              <div className="rounded-2xl bg-white border border-[#0B1324]/10 p-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#0B1324]/75">Item subtotal</span>
                  <span className="font-mono tabular-nums font-medium">₹{subtotalInr}</span>
                </div>
                <div className="flex justify-between text-xs text-[#0B1324]/65">
                  <span>
                    {fulfillmentMode === 'pickup'
                      ? 'Self-pickup fee'
                      : 'Demo delivery fee (sample rule)'}
                  </span>
                  <span className="font-mono tabular-nums">₹{demoDeliveryFeeInr}</span>
                </div>
                <div className="flex justify-between text-xs text-[#0B1324]/65">
                  <span>Demo GST 5% (sample rule)</span>
                  <span className="font-mono tabular-nums">₹{demoTaxesInr}</span>
                </div>
                <div className="pt-2.5 border-t border-[#0B1324]/10 flex justify-between font-bold text-base">
                  <span>Estimated Total</span>
                  <span className="font-mono tabular-nums">₹{totalInr}</span>
                </div>
                <p className="text-[11px] text-[#0B1324]/55 pt-1">
                  Demo checkout only — fees and taxes follow sample preview rules; live ordering API
                  is not connected.
                </p>
              </div>
            </>
          )}

          {/* Account Order History Section */}
          <div className="pt-2 border-t border-[#0B1324]/10 space-y-3">
            {isSignedIn ? (
              <>
                <h3 className="font-display text-sm font-bold text-[#0B1324]">
                  Past Orders
                </h3>
                {ordersNotice && (
                  <p className="text-xs text-[#9A3412] bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                    {ordersNotice}
                  </p>
                )}
                {savedOrders.length === 0 ? (
                  <p className="text-xs text-[#0B1324]/60">
                    Confirmed orders will appear here across sessions.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {savedOrders.slice(0, 5).map((order) => (
                      <li
                        key={order.referenceId}
                        className="rounded-xl bg-white border border-[#0B1324]/10 p-3 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#0B1324] truncate">
                            {order.restaurantName}
                          </span>
                          <span className="font-mono font-semibold tabular-nums">
                            ₹{order.totalInr}
                          </span>
                        </div>
                        <p className="text-[#0B1324]/60">
                          Ref #{order.referenceId} ·{' '}
                          {order.items.reduce((sum, i) => sum + i.quantity, 0)} item(s)
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              onSignIn && (
                <div className="rounded-2xl bg-white border border-[#0B1324]/10 p-4 flex items-center justify-between gap-3">
                  <p className="text-xs text-[#0B1324]/75 leading-relaxed">
                    Sign in with Google to save your confirmed orders across visits.
                  </p>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="shrink-0 rounded-xl bg-[#0B1324] px-3 py-2 text-xs font-semibold text-[#FAF7F2] hover:bg-[#172542] transition-colors"
                  >
                    Sign in
                  </button>
                </div>
              )
            )}
          </div>
        </div>

        {/* Footer CTA */}
        {cart.length > 0 && (
          <div className="p-5 border-t border-[#0B1324]/10 bg-white">
            <button
              type="button"
              onClick={onRequestOrderConfirmation}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#F5A623] px-5 py-3.5 text-sm font-bold text-[#0B1324] hover:bg-[#e59817] transition-colors min-h-[48px]"
            >
              <span>Review &amp; Place Order</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
