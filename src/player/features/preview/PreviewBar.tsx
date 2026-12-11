import React, { useEffect, useState } from "react";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Headphones from "@mui/icons-material/HeadphonesRounded";
import Close from "@mui/icons-material/CloseRounded";

import { usePreview, previewPosition, stopPreview } from "./previewStore";

function formatTime(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

type PreviewBarProps = {
  /** Troca a música do Discord pela prévia: fadeMs 0 = na hora */
  onSwitch: (fadeMs: number) => void;
};

/** Barra do Modo fone: mostra a prévia e os botões de troca */
export function PreviewBar({ onSwitch }: PreviewBarProps) {
  const preview = usePreview();
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!preview) {
      return;
    }
    const timer = setInterval(() => setTick((t) => t + 1), 500);
    return () => clearInterval(timer);
  }, [preview]);

  if (!preview) {
    return null;
  }

  return (
    <Stack
      direction="row"
      alignItems="center"
      gap={1}
      sx={{
        mb: 1,
        p: 1,
        borderRadius: 2,
        backgroundColor: "rgba(83, 32, 192, 0.35)",
      }}
    >
      <Headphones color="secondary" />
      <Stack sx={{ minWidth: 0, flexGrow: 1 }}>
        <Typography variant="caption" color="text.secondary">
          No fone: atual à esquerda · prévia à direita
        </Typography>
        <Typography noWrap>
          {preview.track.title} · {formatTime(previewPosition(preview))}
        </Typography>
      </Stack>
      <Tooltip title="A música atual sai devagar e a prévia entra devagar no Discord">
        <Button variant="outlined" size="small" onClick={() => onSwitch(6000)}>
          Trocar devagar
        </Button>
      </Tooltip>
      <Tooltip title="Corta a música atual e a prévia entra na hora no Discord">
        <Button variant="contained" size="small" onClick={() => onSwitch(0)}>
          Trocar na hora
        </Button>
      </Tooltip>
      <Tooltip title="Parar a prévia">
        <IconButton aria-label="Parar a prévia" onClick={stopPreview}>
          <Close />
        </IconButton>
      </Tooltip>
    </Stack>
  );
}
