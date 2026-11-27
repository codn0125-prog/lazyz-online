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
        cream: "#F3EFE6",
        paper: "#FBF9F4",
        ink: "#1E1C19",
        sub: "#6F685D",
        line: "#D8D1C2",
        carrot: {
          DEFAULT: "#D9472B",
          soft: "#F6E2DA",
          deep: "#A93620",
        },
        mint: {
          DEFAULT: "#2F6B4F",
          soft: "#E3EEE7",
          deep: "#1F4D38",
        },
        butter: "#EBD35C",
        sky: "#8EC9EE",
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
        hand: ["Gowun Batang", "Nanum Myeongjo", "serif"],
        serif: ["Gowun Batang", "Nanum Myeongjo", "serif"],
        mono: ["IBM Plex Mono", "ui-monospace", "Menlo", "monospace"],
      },
      boxShadow: {
        card: "3px 3px 0 0 #1E1C19",
        lift: "4px 4px 0 0 #1E1C19",
        btn: "2px 2px 0 0 #1E1C19",
        ink: "2px 2px 0 0 #1E1C19",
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
