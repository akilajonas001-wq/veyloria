import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        void: "#060812",
        abyss: "#0a0d1a",
        ink: "#0e1222",
        slate: "#151a2e",
        mist: "#a9b0cf",
        silver: "#d7dcf0",
        violet: {
          300: "#c4b5fd",
          400: "#a78bfa",
          500: "#8b5cf6",
          600: "#7c3aed",
          700: "#6d28d9",
        },
        royal: "#4f46e5",
        gold: "#d8b56a",
        ice: "#7dd3fc",
      },
      fontFamily: {
        display: ["var(--font-cinzel)", "serif"],
        body: ["var(--font-manrope)", "sans-serif"],
        accent: ["var(--font-cormorant)", "serif"],
      },
      boxShadow: {
        glow: "0 0 40px rgba(139, 92, 246, 0.18)",
        card: "0 24px 60px -28px rgba(0, 0, 0, 0.9)",
        gold: "0 0 30px rgba(216, 181, 106, 0.16)",
      },
      backgroundImage: {
        "aurora": "radial-gradient(circle at 20% 10%, rgba(109,40,217,.28), transparent 38%), radial-gradient(circle at 80% 0%, rgba(37,99,235,.2), transparent 35%), radial-gradient(circle at 50% 100%, rgba(139,92,246,.1), transparent 50%)",
        "glass": "linear-gradient(145deg, rgba(255,255,255,.055), rgba(255,255,255,.015))",
      },
      keyframes: {
        float: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-12px)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "0% 50%" },
          "100%": { backgroundPosition: "100% 50%" },
        },
        pulseGlow: {
          "0%, 100%": { opacity: ".55", transform: "scale(1)" },
          "50%": { opacity: "1", transform: "scale(1.04)" },
        },
        fadeUp: {
          "0%": { opacity: "0", transform: "translateY(10px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        spinSlow: {
          from: { transform: "rotate(0deg)" },
          to: { transform: "rotate(360deg)" },
        },
      },
      animation: {
        float: "float 7s ease-in-out infinite",
        shimmer: "shimmer 5s linear infinite alternate",
        pulseGlow: "pulseGlow 5s ease-in-out infinite",
        fadeUp: "fadeUp .45s ease-out both",
        spinSlow: "spinSlow 18s linear infinite",
      },
    },
  },
  plugins: [],
};

export default config;
