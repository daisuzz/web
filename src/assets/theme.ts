import {createTheme} from "@mui/material";

const SANS = [
    "-apple-system",
    "BlinkMacSystemFont",
    '"Segoe UI"',
    '"Hiragino Sans"',
    '"Hiragino Kaku Gothic ProN"',
    '"Noto Sans JP"',
    "Meiryo",
    "sans-serif",
].join(",");
const MONO = ["ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"].join(",");

const bg = "#ffffff";
const text = "#1f2328";
const muted = "#656d76";
const accent = "#0b57d0";

export const theme = createTheme({
    typography: {
        fontFamily: SANS,
    },
    palette: {
        mode: "light",
        background: {
            default: bg,
            paper: bg,
        },
        text: {
            primary: text,
            secondary: muted,
        },
    },
    components: {
        MuiCssBaseline: {
            styleOverrides: {
                ":root": {
                    colorScheme: "light",
                    "--font-sans": SANS,
                    "--font-mono": MONO,
                    "--color-bg": bg,
                    "--color-header-bg": bg,
                    "--color-row-hover": "#f6f8fa",
                    "--color-border": "#e5e7eb",
                    "--color-border-strong": "#d0d7de",
                    "--color-heading": "#111418",
                    "--color-text": text,
                    "--color-title": text,
                    "--color-body": text,
                    "--color-muted": muted,
                    "--color-label": muted,
                    "--color-dim": "#8c959f",
                    "--color-date": muted,
                    "--color-accent": accent,
                    "--color-green": text,
                    "--color-qiita": muted,
                    "--color-site": muted,
                    "--color-site-border": "#d0d7de",
                    "--color-comment": "#6e7781",
                    "--color-code-text": text,
                    "--color-code-keyword": "#cf222e",
                    "--color-code-string": "#0a3069",
                    "--color-code-header-bg": "#f6f8fa",
                    "--color-code-bg": "#f6f8fa",
                    "--color-selection": "rgba(11, 87, 208, 0.12)",
                    "--color-backdrop": "rgba(17, 20, 24, 0.35)",
                },
                body: {
                    backgroundColor: "var(--color-bg)",
                    color: "var(--color-text)",
                    fontSize: "16px",
                    lineHeight: 1.7,
                    WebkitFontSmoothing: "antialiased",
                },
                "code, pre, kbd, samp": {
                    fontFamily: "var(--font-mono)",
                },
                a: {
                    color: "inherit",
                    textDecoration: "none",
                },
                "a:hover": {
                    color: "var(--color-accent)",
                    textDecoration: "underline",
                    textUnderlineOffset: "3px",
                },
                "::selection": {
                    backgroundColor: "var(--color-selection)",
                },
            },
        },
    },
});
