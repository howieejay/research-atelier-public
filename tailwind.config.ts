import type { Config } from "tailwindcss";

export default {
  darkMode: ["selector", '[data-theme="dark"]'],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "rgb(var(--canvas) / <alpha-value>)",
        sidebar: "rgb(var(--sidebar) / <alpha-value>)",
        surface: "rgb(var(--surface) / <alpha-value>)",
        "surface-hover": "rgb(var(--surface-hover) / <alpha-value>)",
        "surface-selected": "rgb(var(--surface-selected) / <alpha-value>)",
        subtle: "rgb(var(--subtle) / <alpha-value>)",
        ink: "rgb(var(--ink) / <alpha-value>)",
        secondary: "rgb(var(--secondary) / <alpha-value>)",
        placeholder: "rgb(var(--placeholder) / <alpha-value>)",
        muted: "rgb(var(--muted) / <alpha-value>)",
        line: "rgb(var(--line) / <alpha-value>)",
        "focus-ring": "rgb(var(--focus-ring) / <alpha-value>)",
        primary: "rgb(var(--primary) / <alpha-value>)",
        "primary-hover": "rgb(var(--primary-hover) / <alpha-value>)",
        "primary-dark": "rgb(var(--primary-dark) / <alpha-value>)",
        "primary-soft": "rgb(var(--primary-soft) / <alpha-value>)",
        "on-primary": "rgb(var(--on-primary) / <alpha-value>)",
        scrim: "rgb(var(--scrim) / <alpha-value>)",
        mint: "rgb(var(--mint) / <alpha-value>)",
        "mint-strong": "rgb(var(--mint-strong) / <alpha-value>)",
        "mint-soft": "rgb(var(--mint-soft) / <alpha-value>)",
        cream: "rgb(var(--cream) / <alpha-value>)",
        "cream-strong": "rgb(var(--cream-strong) / <alpha-value>)",
        "cream-soft": "rgb(var(--cream-soft) / <alpha-value>)",
        purple: "rgb(var(--purple) / <alpha-value>)",
        "purple-strong": "rgb(var(--purple-strong) / <alpha-value>)",
        "purple-soft": "rgb(var(--purple-soft) / <alpha-value>)",
        pink: "rgb(var(--pink) / <alpha-value>)",
        "pink-strong": "rgb(var(--pink-strong) / <alpha-value>)",
        danger: "rgb(var(--danger) / <alpha-value>)",
        "danger-soft": "rgb(var(--danger-soft) / <alpha-value>)"
      },
      borderRadius: {
        card: "var(--radius-card)",
        control: "var(--radius-control)",
        menu: "var(--radius-menu)",
        dialog: "var(--radius-dialog)"
      },
      boxShadow: {
        card: "var(--shadow-card)",
        "card-hover": "var(--shadow-card-hover)",
        popover: "var(--shadow-popover)",
        float: "var(--shadow-float)",
        sidebar: "var(--shadow-sidebar)"
      },
      height: {
        "control-sm": "var(--control-sm)",
        control: "var(--control-md)",
        "control-lg": "var(--control-lg)"
      },
      fontFamily: {
        sans: ["Inter", "\"Microsoft YaHei\"", "ui-sans-serif", "sans-serif"],
        mono: ["\"Cascadia Code\"", "Consolas", "monospace"]
      },
      keyframes: {
        "fade-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" }
        },
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" }
        }
      },
      animation: {
        "fade-in": "fade-in 150ms ease-out both",
          "fade-up": "fade-up 220ms ease-out both"
      }
    }
  },
  plugins: []
} satisfies Config;

