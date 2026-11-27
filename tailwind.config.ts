import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        cream: "#FBF3E4",
        paper: "#FFFDF8",
        ink: "#2A211A",
        sub: "#7D6B57",
        line: "#EADFCB",
        carrot: {
          DEFAULT: "#FF6A2C",
          soft: "#FFEBDD",
          deep: "#D64E17",
        },
        mint: {
          DEFAULT: "#17936A",
          soft: "#E1F4EA",
          deep: "#0E6B4C",
        },
        butter: "#FFD75E",
        grape: "#6B5BD2",
      },
      fontFamily: {
        sans: [
          "Pretendard Variable",
          "Pretendard",
          "-apple-system",
          "BlinkMacSystemFont",
          "system-ui",
          "Apple SD Gothic Neo",
          "Malgun Gothic",
          "sans-serif",
        ],
        hand: ["Gaegu", "Pretendard Variable", "Pretendard", "sans-serif"],
      },
      boxShadow: {
        card: "0 3px 0 0 #EFE4D2",
        lift: "0 10px 30px -12px rgba(90, 60, 20, 0.28)",
        btn: "0 3px 0 0 #D64E17",
        ink: "0 3px 0 0 #14100C",
      },
      borderRadius: {
        "4xl": "28px",
      },
      keyframes: {
        rise: {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        sheet: {
          "0%": { transform: "translateY(100%)" },
          "100%": { transform: "translateY(0)" },
        },
        fade: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        pop: {
          "0%": { transform: "scale(.94)", opacity: "0" },
          "60%": { transform: "scale(1.02)", opacity: "1" },
          "100%": { transform: "scale(1)", opacity: "1" },
        },
        pulseDot: {
          "0%": { boxShadow: "0 0 0 0 rgba(23,147,106,.55)" },
          "70%": { boxShadow: "0 0 0 7px rgba(23,147,106,0)" },
          "100%": { boxShadow: "0 0 0 0 rgba(23,147,106,0)" },
        },
        wiggle: {
          "0%,100%": { transform: "rotate(-3deg)" },
          "50%": { transform: "rotate(3deg)" },
        },
      },
      animation: {
        rise: "rise .35s ease-out both",
        sheet: "sheet .28s cubic-bezier(.22,1,.36,1) both",
        fade: "fade .2s ease-out both",
        pop: "pop .32s ease-out both",
        pulseDot: "pulseDot 2s infinite",
        wiggle: "wiggle 2.4s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
