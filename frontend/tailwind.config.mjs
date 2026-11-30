export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "Segoe UI", "Roboto", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "Consolas", "monospace"],   // instrument-style digits for times and readings
      },
      colors: {
        canvas: "#F6F7F9",                         // off-white page background
        brand: {                                   // deep "space blue" accent
          50: "#EEF3FB", 100: "#DCE6F6", 200: "#B9CCEC", 300: "#8EAADD", 400: "#5F84CA",
          500: "#3A64B5", 600: "#1F4B99", 700: "#183C7C", 800: "#132F61", 900: "#0D2045",
        },
      },
      boxShadow: {
        card: "0 1px 2px rgba(15,23,42,0.04), 0 1px 3px rgba(15,23,42,0.05)",
        lift: "0 6px 20px -6px rgba(15,23,42,0.12)",
      },
    },
  },
  plugins: [],
};
