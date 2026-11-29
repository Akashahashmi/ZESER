import React, { useState } from 'react';
import { Mic, ShoppingBag, Menu, X, LogIn, LogOut } from 'lucide-react';

interface NavbarProps {
  cartCount: number;
  userEmail?: string | null;
  userDisplayName?: string | null;
  onSignIn?: () => void;
  onSignOut?: () => void;
  onOpenVoice: () => void;
  onOpenCart: () => void;
  onNavigate: (sectionId: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  cartCount,
  userEmail,
  userDisplayName,
  onSignIn,
  onSignOut,
  onOpenVoice,
  onOpenCart,
  onNavigate,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNavClick = (id: string) => {
    setMobileOpen(false);
    onNavigate(id);
  };

  return (
    <header className="fixed top-3 left-0 right-0 z-40 px-3 sm:px-6 pointer-events-none">
      <div className="mx-auto max-w-6xl pointer-events-auto rounded-2xl bg-[#FAF7F2]/95 backdrop-blur-md border border-[#0B1324]/10 shadow-sm px-4 sm:px-6 py-2.5 sm:py-3">
        <div className="flex items-center justify-between gap-4 md:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              handleNavClick('top');
            }}
            className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-[#0B1324] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E8920C] rounded-md"
          >
            ZESER
          </a>

          {/* Zone 2: Clean Typography Nav Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#0B1324]/75"
          >
            <button
              type="button"
              onClick={() => handleNavClick('discover')}
              className="hover:text-[#0B1324] transition-colors whitespace-nowrap shrink-0 py-1 border-b border-transparent hover:border-[#0B1324]/40 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E8920C]"
            >
              Discover
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('how-it-works')}
              className="hover:text-[#0B1324] transition-colors whitespace-nowrap shrink-0 py-1 border-b border-transparent hover:border-[#0B1324]/40 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E8920C]"
            >
              How It Works
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('about')}
              className="hover:text-[#0B1324] transition-colors whitespace-nowrap shrink-0 py-1 border-b border-transparent hover:border-[#0B1324]/40 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E8920C]"
            >
              About
            </button>
          </nav>

          {/* Zone 3: Primary Voice/Search Action + Cart Drawer Trigger */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenVoice}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0B1324] px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-[#FAF7F2] hover:bg-[#162340] transition-colors whitespace-nowrap shrink-0 min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8920C]"
            >
              <Mic className="w-4 h-4 text-[#F5A623]" aria-hidden="true" />
              <span>Voice Search</span>
            </button>

            <button
              type="button"
              onClick={onOpenCart}
              aria-label={`Open cart with ${cartCount} items`}
              className="relative inline-flex items-center gap-1.5 rounded-xl border border-[#0B1324]/15 bg-white/80 px-3 py-2 text-xs sm:text-sm font-semibold text-[#0B1324] hover:bg-white transition-colors whitespace-nowrap shrink-0 min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8920C]"
            >
              <ShoppingBag className="w-4 h-4" aria-hidden="true" />
              <span className="font-mono tabular-nums">{cartCount}</span>
            </button>

            {userEmail ? (
              <button
                type="button"
                onClick={onSignOut}
                title={`Signed in as ${userEmail} — Click to sign out`}
                aria-label={`Sign out (${userDisplayName || userEmail})`}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[#0B1324]/15 bg-white/80 px-3 py-2 text-xs font-semibold text-[#0B1324] hover:bg-white transition-colors whitespace-nowrap shrink-0 min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8920C]"
              >
                <span className="max-w-[110px] truncate">
                  {userDisplayName || userEmail.split('@')[0]}
                </span>
                <LogOut className="w-3.5 h-3.5 text-[#0B1324]/65" aria-hidden="true" />
              </button>
            ) : (
              onSignIn && (
                <button
                  type="button"
                  onClick={onSignIn}
                  aria-label="Sign in with Google"
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[#0B1324]/15 bg-white/80 px-3 py-2 text-xs font-semibold text-[#0B1324] hover:bg-white transition-colors whitespace-nowrap shrink-0 min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8920C]"
                >
                  <LogIn className="w-3.5 h-3.5 text-[#B46905]" aria-hidden="true" />
                  <span>Sign in</span>
                </button>
              )
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-expanded={mobileOpen}
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              className="md:hidden inline-flex items-center justify-center rounded-xl border border-[#0B1324]/15 bg-white/80 p-2 text-[#0B1324] min-w-[40px] min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8920C]"
            >
              {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Compact Dropdown */}
        {mobileOpen && (
          <nav
            aria-label="Mobile navigation"
            className="md:hidden mt-3 pt-3 border-t border-[#0B1324]/10 flex items-center justify-between gap-4 text-sm font-medium text-[#0B1324]"
          >
            <button
              type="button"
              onClick={() => handleNavClick('discover')}
              className="py-2 px-2 hover:text-[#E8920C] transition-colors whitespace-nowrap"
            >
              Discover
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('how-it-works')}
              className="py-2 px-2 hover:text-[#E8920C] transition-colors whitespace-nowrap"
            >
              How It Works
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('about')}
              className="py-2 px-2 hover:text-[#E8920C] transition-colors whitespace-nowrap"
            >
              About
            </button>
            {userEmail ? (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onSignOut?.();
                }}
                className="py-2 px-2 text-[#9A3412] hover:underline whitespace-nowrap"
              >
                Sign out
              </button>
            ) : (
              onSignIn && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onSignIn();
                  }}
                  className="py-2 px-2 text-[#B46905] font-semibold hover:underline whitespace-nowrap"
                >
                  Sign in
                </button>
              )
            )}
          </nav>
        )}
      </div>
    </header>
  );
};
