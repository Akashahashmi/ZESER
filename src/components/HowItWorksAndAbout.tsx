import React from 'react';
import { motion } from 'motion/react';

const STEPS = [
  {
    number: '01',
    title: 'Step 1 — Speak naturally',
    description: 'Tell ZESER what you want to eat.',
  },
  {
    number: '02',
    title: 'Step 2 — Discover your options',
    description: 'Explore nearby restaurants and compare available information.',
  },
  {
    number: '03',
    title: 'Step 3 — Build your order',
    description: 'Select items through voice or text and review the cart.',
  },
  {
    number: '04',
    title: 'Step 4 — Confirm with confidence',
    description: 'Check the order summary before proceeding.',
  },
];

export const HowItWorksAndAbout: React.FC = () => {
  return (
    <>
      {/* How It Works Section */}
      <section id="how-it-works" className="py-14 sm:py-20 px-3 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#B46905]">
              How It Works
            </p>
            <h2
              className="mt-2 font-display font-extrabold tracking-tight text-[#0B1324] leading-[1.1]"
              style={{ fontSize: 'clamp(1.85rem, 3vw, 2.65rem)', textWrap: 'balance' }}
            >
              Four deliberate steps from craving to confirmation.
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {STEPS.map((step, index) => (
              <motion.div
                key={step.number}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.35, delay: index * 0.06 }}
                className="rounded-2xl bg-white border border-[#0B1324]/10 p-6 flex flex-col justify-between"
              >
                <div>
                  <span className="font-mono text-xs font-semibold text-[#B46905] tabular-nums">
                    {step.number}
                  </span>
                  <h3 className="mt-3 font-display text-lg font-bold text-[#0B1324]">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm text-[#0B1324]/75 leading-relaxed">
                    {step.description}
                  </p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* About Section */}
      <section id="about" className="pb-16 sm:pb-24 px-3 sm:px-6">
        <div className="mx-auto max-w-6xl rounded-3xl bg-[#0B1324] text-[#FAF7F2] p-8 sm:p-12 lg:p-14">
          <div className="max-w-3xl space-y-4">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#F5A623]">
              About ZESER
            </p>
            <h2
              className="font-display font-extrabold tracking-tight text-[#FAF7F2] leading-[1.1]"
              style={{ fontSize: 'clamp(1.75rem, 2.8vw, 2.5rem)', textWrap: 'balance' }}
            >
              Zero-Frictional But Speech-Experience Restaurant System.
            </h2>
            <p className="text-base text-[#FAF7F2]/80 leading-relaxed max-w-2xl">
              ZESER reduces friction in food discovery and ordering through conversational
              interaction. Instead of tapping through nested filters and cluttered menus, diners
              across India can ask naturally, compare verified facts side by side, build a cart
              step by step, and review a transparent summary before confirming.
            </p>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-[#0B1324]/10 py-8 pb-28 sm:pb-10 px-3 sm:px-6">
        <div className="mx-auto max-w-6xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#0B1324]/65">
          <div>
            <span className="font-display font-bold text-sm text-[#0B1324] mr-2">ZESER</span>
            <span>Every Order, Understood.</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#0B1324] underline underline-offset-2"
            >
              © OpenStreetMap contributors (ODbL)
            </a>
            <a href="#discover" className="hover:text-[#0B1324]">
              Discover
            </a>
            <a href="#how-it-works" className="hover:text-[#0B1324]">
              How It Works
            </a>
            <a href="#about" className="hover:text-[#0B1324]">
              About
            </a>
          </div>
        </div>
      </footer>
    </>
  );
};
