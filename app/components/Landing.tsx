"use client";

import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";

import { C } from "@/lib/theme";
import { useAppState } from "./AppState";

export default function Landing() {
  const { setStartOpen } = useAppState();
  return (
    <Container maxWidth="sm">
      <Stack sx={{ minHeight: "calc(100svh - 120px)", alignItems: "center", justifyContent: "center", textAlign: "center", py: 6 }} spacing={5}>
        {/* Figma 와 같은 두 줄 구성을 유지하도록 화면 폭에 맞춰 크기 조절 */}
        <Typography component="h1" sx={{ fontFamily: "var(--font-gugi)", fontSize: "clamp(1.45rem, 6.4vw, 2.6rem)", lineHeight: 1.45, whiteSpace: "nowrap" }}>
          화물 정산을 위한
          <br />
          혁신적인 블록체인 프로그램
        </Typography>
        <Button
          size="large"
          onClick={() => setStartOpen(true)}
          sx={{ width: 300, maxWidth: "100%", height: 73, borderRadius: "25px", fontSize: "1.9rem", bgcolor: C.sky, "&:hover": { bgcolor: C.sky } }}
        >
          시작하기
        </Button>
      </Stack>
    </Container>
  );
}
