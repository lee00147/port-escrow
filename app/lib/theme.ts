"use client";

import { createTheme } from "@mui/material/styles";

/**
 * Neo-brutalism: 흰 바탕 + 굵은 검정 테두리 + 단색 하드 섀도우.
 * 색은 Figma 의 Colors/Blue(#0088FF) 와 하늘색 계열만 사용한다. 그라데이션 없음.
 */
export const C = {
  ink: "#0A0A0A",
  blue: "#0088FF",
  blueDeep: "#0057B8",
  sky: "#8ED1FF",
  skyLight: "#D9F0FF",
  paper: "#FFFFFF",
  page: "#F4FAFF",
  muted: "#4B5563",
};

export const BORDER = 3;
export const SHADOW = `4px 4px 0 ${C.ink}`;
/** 호버 시 테두리를 굵게: 안쪽 2px 를 더 칠해 레이아웃 이동 없이 3px → 5px */
export const HOVER_SHADOW = `inset 0 0 0 2px ${C.ink}, 4px 4px 0 ${C.ink}`;
export const PRESS_SHADOW = `inset 0 0 0 2px ${C.ink}, 1px 1px 0 ${C.ink}`;

export const DISPLAY_FONT = "var(--font-gugi), var(--font-plex), sans-serif";
export const MONO_FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

/** 브루탈 박스 공통 스타일 (interactive=true 면 호버 시 테두리 강조) */
export function brutal(bg: string = C.paper, interactive = false) {
  return {
    bgcolor: bg,
    border: `${BORDER}px solid ${C.ink}`,
    borderRadius: "14px",
    boxShadow: SHADOW,
    ...(interactive && {
      cursor: "pointer",
      transition: "box-shadow .12s, transform .12s",
      "&:hover": { boxShadow: HOVER_SHADOW },
      "&:active": { boxShadow: PRESS_SHADOW, transform: "translate(3px, 3px)" },
    }),
  } as const;
}

const theme = createTheme({
  palette: {
    mode: "light",
    primary: { main: C.blue, dark: C.blueDeep, contrastText: C.ink },
    secondary: { main: C.sky, contrastText: C.ink },
    error: { main: "#E0002B" },
    warning: { main: "#FFC400", contrastText: C.ink },
    success: { main: C.blueDeep },
    info: { main: C.sky },
    background: { default: C.page, paper: C.paper },
    text: { primary: C.ink, secondary: C.muted },
    divider: C.ink,
  },
  shape: { borderRadius: 4 },
  shadows: Array(25).fill("none") as never,
  typography: {
    fontFamily: "var(--font-plex), 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif",
    h1: { fontFamily: DISPLAY_FONT, fontWeight: 400 },
    h2: { fontFamily: DISPLAY_FONT, fontWeight: 400 },
    h3: { fontFamily: DISPLAY_FONT, fontWeight: 400 },
    h4: { fontFamily: DISPLAY_FONT, fontWeight: 400 },
    h5: { fontFamily: DISPLAY_FONT, fontWeight: 400 },
    h6: { fontFamily: DISPLAY_FONT, fontWeight: 400 },
    button: { fontFamily: DISPLAY_FONT, fontWeight: 400, textTransform: "none", letterSpacing: 0, fontSize: "1rem" },
    body1: { fontWeight: 500 },
    body2: { fontWeight: 500 },
    overline: { fontFamily: DISPLAY_FONT, letterSpacing: 0, fontSize: "0.85rem", lineHeight: 1.4 },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: { wordBreak: "keep-all", backgroundColor: C.page },
        "::selection": { background: C.sky },
        // 지갑 선택 창이 전체 화면 다이얼로그(z 1300) 위에 뜨도록
        ".wallet-adapter-modal": { fontFamily: "var(--font-plex), sans-serif", zIndex: "1600 !important" },
      },
    },
    MuiButtonBase: { defaultProps: { disableRipple: true } },
    MuiButton: {
      defaultProps: { disableElevation: true, variant: "contained" },
      styleOverrides: {
        root: {
          border: `${BORDER}px solid ${C.ink}`,
          borderRadius: 14,
          boxShadow: SHADOW,
          color: C.ink,
          paddingInline: 20,
          transition: "box-shadow .12s, transform .12s, background-color .12s",
          "&:hover": { boxShadow: HOVER_SHADOW, border: `${BORDER}px solid ${C.ink}` },
          "&:active": { boxShadow: PRESS_SHADOW, transform: "translate(3px, 3px)" },
          "&.Mui-disabled": { border: `${BORDER}px solid #9CA3AF`, boxShadow: "none", color: "#6B7280", backgroundColor: "#EEF1F4" },
          "&.Mui-focusVisible": { outline: `3px solid ${C.blue}`, outlineOffset: 3 },
        },
        contained: { "&:hover": { boxShadow: HOVER_SHADOW } },
        outlined: { backgroundColor: C.paper, color: C.ink, "&:hover": { backgroundColor: C.paper } },
        text: { border: "none", boxShadow: "none", "&:hover": { border: "none", boxShadow: "none", textDecoration: "underline" }, "&:active": { transform: "none", boxShadow: "none" } },
        sizeSmall: { paddingInline: 12, fontSize: "0.9rem", borderRadius: 10 },
        sizeLarge: { paddingBlock: 12, fontSize: "1.15rem" },
      },
      variants: [
        { props: { variant: "contained", color: "primary" }, style: { backgroundColor: C.blue, color: C.ink, "&:hover": { backgroundColor: C.blue } } },
        { props: { variant: "contained", color: "secondary" }, style: { backgroundColor: C.sky, "&:hover": { backgroundColor: C.sky } } },
        { props: { variant: "contained", color: "error" }, style: { backgroundColor: "#FFD6DD", color: C.ink, "&:hover": { backgroundColor: "#FFD6DD" } } },
      ],
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: { outlined: { border: `${BORDER}px solid ${C.ink}` } },
    },
    MuiCard: {
      defaultProps: { elevation: 0 },
      styleOverrides: { root: { border: `${BORDER}px solid ${C.ink}`, borderRadius: 18, boxShadow: `6px 6px 0 ${C.ink}` } },
    },
    MuiCardHeader: {
      styleOverrides: {
        root: { paddingBottom: 0 },
        title: { fontFamily: DISPLAY_FONT, fontSize: "1.35rem" },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 12,
          backgroundColor: C.paper,
          "& .MuiOutlinedInput-notchedOutline": { borderWidth: BORDER, borderColor: C.ink, transition: "border-width .1s" },
          "&:hover .MuiOutlinedInput-notchedOutline": { borderWidth: 5, borderColor: C.ink },
          "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderWidth: 5, borderColor: C.blue },
          "&.Mui-error .MuiOutlinedInput-notchedOutline": { borderColor: "#E0002B" },
        },
      },
    },
    MuiInputLabel: {
      styleOverrides: { root: { color: C.ink, fontWeight: 700, "&.Mui-focused": { color: C.blueDeep } } },
    },
    MuiFormHelperText: { styleOverrides: { root: { fontWeight: 600, marginLeft: 4 } } },
    MuiTextField: { defaultProps: { fullWidth: true } },
    MuiChip: {
      styleOverrides: {
        root: { border: `2px solid ${C.ink}`, borderRadius: 8, fontFamily: DISPLAY_FONT, fontWeight: 400, fontSize: "0.85rem" },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: { border: `${BORDER}px solid ${C.ink}`, borderRadius: 12, color: C.ink, fontWeight: 600, alignItems: "center" },
        icon: { color: `${C.ink} !important` },
      },
      variants: [
        { props: { severity: "warning" }, style: { backgroundColor: "#FFF3C4" } },
        { props: { severity: "error" }, style: { backgroundColor: "#FFD6DD" } },
        { props: { severity: "info" }, style: { backgroundColor: C.skyLight } },
        { props: { severity: "success" }, style: { backgroundColor: C.skyLight } },
      ],
    },
    MuiMenu: {
      styleOverrides: { paper: { border: `${BORDER}px solid ${C.ink}`, borderRadius: 12, boxShadow: SHADOW, marginTop: 6 } },
    },
    MuiAutocomplete: {
      styleOverrides: { paper: { border: `${BORDER}px solid ${C.ink}`, borderRadius: 12, boxShadow: SHADOW, marginTop: 6 } },
    },
    MuiSlider: {
      styleOverrides: {
        rail: { backgroundColor: C.paper, border: `2px solid ${C.ink}`, height: 10, opacity: 1 },
        track: { backgroundColor: C.blue, border: `2px solid ${C.ink}`, height: 10 },
        thumb: {
          width: 22,
          height: 22,
          borderRadius: 6,
          backgroundColor: C.paper,
          border: `3px solid ${C.ink}`,
          "&:hover, &.Mui-focusVisible, &.Mui-active": { boxShadow: `0 0 0 3px ${C.ink}` },
        },
        markLabel: { fontWeight: 700, fontSize: 12 },
        mark: { display: "none" },
      },
    },
    MuiSwitch: {
      styleOverrides: {
        track: { backgroundColor: C.paper, border: `2px solid ${C.ink}`, opacity: "1 !important" },
        thumb: { border: `2px solid ${C.ink}`, boxShadow: "none" },
      },
    },
    MuiTooltip: {
      defaultProps: { arrow: false },
      styleOverrides: { tooltip: { backgroundColor: C.ink, borderRadius: 6, fontFamily: MONO_FONT, fontSize: 12 } },
    },
    MuiDivider: { styleOverrides: { root: { borderColor: C.ink, borderBottomWidth: 2 } } },
    MuiLink: { styleOverrides: { root: { color: C.ink, fontWeight: 700 } } },
  },
});

export default theme;
